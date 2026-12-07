# Memory, Not Context: A Successful Experiment in Giving Agents Infinite Situational Memory

When it comes to new technology, I sometimes like to take a 10,000-foot view so I don't tunnel-vision on the obvious way it's supposed to be used. For better or worse, that's made me pretty comfortable manipulating the context in agent threads. There's nothing that says a dog can't play basketball, and there's nothing that says an agent's context has to be exactly what happened in chat, untouched until compaction swaps it all out for one summary. If you've worked on agents, you probably just thought of a list of reasons why that's usually an awful idea: it breaks the patterns the model was trained on, it wrecks reasoning traces, it breaks caching, the list goes on. Usually an awful idea is not the same as *always* an awful idea.

Back in 2025, when I first had this idea, agents did their best work in a sweet spot of about 100-200k tokens, and context history could distract just as much as it helped. Models have come a long way since then, but the idea stuck with me: keep the agent in that sweet spot, holding only the context that helps most. Not the raw context history or a generic summary, but a dynamic selection of the best context for the agent right now.

That started to feel like memory to me. Not total recall, but remembering what's relevant for whatever you're focused on right now. Why can't an agent have that? Why does compaction have to be a one-time loss of information that the next 950k tokens of work just have to live with?

## The basic idea

As an agent works, its context fills with information, plenty of which is irrelevant to its current job and serves as nothing but a distraction. A misunderstanding, or the in-the-weeds details of an idea that got thrown out, sits in context until compaction. Then it's a toss-up whether it gets abstracted away or kept as an option that was explored, minus the details of why it was dropped. The only real tool most harnesses have for this is subagents: hand off side work and get a summary back when it's done. But that only works if the main agent knows ahead of time that the work is a side quest and delegates it properly.

<!-- fig 1: The hotel it forgot -->

I wanted context management that works more like human memory: something that shifts its focus along with the agent's attention and gives it roughly the 100k tokens of memory and history that matter most for the job in front of it. Important things stay sharp. Irrelevant details go fuzzy. In practice, that means swapping the compaction summary for a much bigger memory block, where every piece of earlier work can be shown at its own level of detail, anywhere from one sentence to the original raw output, picked based on what the agent is about to do.

Say an agent doing backend work goes to test its code, hits an environment problem, and spends a long time debugging it. While it's debugging, the backend work shrinks to summaries and the troubleshooting stays detailed. Once the environment is fixed, the backend work comes back in full and the troubleshooting collapses to a couple of sentences: hit an issue, worked on it for a while, here's the fix, carry on.

<!-- fig 2: The dial: one history, three moments -->

## Creating a Proof of Concept

I built this as a plugin for [OpenCode](https://opencode.ai), since I wanted to test it against a real harness on real work, not just a toy mock of it. The plugin turns off OpenCode's own compaction and shows the model my version of the history instead. So every session has three versions of its history: the raw one, which the plugin never edits; the same history broken down at every level of detail; and the version the model actually sees, built from the other two.

The first version was the idea in its purest form: every time the user sent a message, a memory agent re-picked the level of detail for every chunk of history. It felt elegant. On its first full benchmark run, it scored below plain early compaction, the dumbest baseline I had.

Remember the reasons why context manipulation is normally an awful idea? Well, the first implementation ran into the reasoning degradation case and was punished for it. In one run it rewrote the context more than 70 times, and every rewrite threw away the model's earlier thinking. I'd basically recreated the ARC-AGI-3 problem, where the harness causes the reasoning to be lost, horribly degrading model performance in the process. It also once misread what the user meant and collapsed about 40 chunks of history to a line each, right when they were needed.

<!-- fig 3: What the pure version cost -->

So I took a step back and built a middle version. It kept the memory agent and its recall, but swapped the constant re-leveling for a more detailed, still fairly generic, compaction. It ran on three models across both benchmarks and beat the stock setups on the memory-heavy cases in all six runs. Despite that, I still wanted to prove out the original memory-as-context idea, and I was confident it just needed some tweaks to fix the reasoning loss.

<!-- fig 4: Six for six -->

The final version is basically the original idea, but with roughly 100k tokens of runway before the memory block gets refreshed, instead of the constant change of the first version. That's the one big compromise: **the context only gets rewritten at rebuilds. In between, it's append-only.**

The easiest way to explain how it works is to walk through it. Imagine the working agent (the main agent in the main thread) hitting 200k tokens for the first time. A memory agent running alongside it kicks in and takes everything except the most recent 50k or so tokens, which stays exactly as it happened. It breaks that history into turns (a user message and everything the agent did in response) and tasks (collections of turns that are all focused on the same topic), and writes a one-line and a one-paragraph summary of each. Then it builds the memory block in place of a compaction summary, picking a level for every task: one line, a paragraph, or expanded. Expanded tasks go a step deeper, with a level for each of their turns, up to the turn in full with its important raw tool outputs kept verbatim. Once the block's budget is full, the working agent picks back up.

While it works, the memory agent watches for the working agent needing history it doesn't currently have, and when it spots that, it appends the recovered memory right into the chat. The working agent can also ask for a memory itself with a tool call.

When the context hits 200k again, it all repeats, and here's the important difference from traditional compaction: these don't stack. Compacted information never gets compacted again. The memory agent always builds the block from the entire history, so the tenth rebuild works exactly like the first, just with a longer list of tasks to choose from. That list does keep growing, and the fix for that (which didn't come up in these tests) is to make the system recursive: big, important tasks get their own memory agent, with a slice of the memory block budget to fill.

<!-- fig 5: Walking through a rebuild -->

Plot context size over a session and a normal harness gives you a long ramp that drops off a cliff at each compaction. This one is a band. And since levels can go up as well as down, old work that just became relevant again gets expanded again, possibly even back to verbatim context, even if it's from 3M tokens ago.

<!-- fig 6: Ramp vs band -->

Appended memories behave almost like results from a web search tool, complete with exact quotes and sources, thanks to an unexpected model behavior in early tests. In early runs, agents flat-out refused to enter figures from memory. “Memory is not a source,” one of them wrote. That's the “models aren't trained for this” problem from the top of the post coming back to haunt us: a block of text claiming to be the agent's memory probably looks a lot like a prompt injection. Quoting the original lines, with where they came from, is what got agents to trust it.

<!-- fig 7: One recall, replayed -->

## Testing it

To test this I needed benchmarks that take millions of tokens to get through, the opposite of most benchmarks, which test short but very hard problems. The few that fit were a pain to run locally, so I made my own.

**A business task.** I built this one first, as a fail-early test of whether the idea was viable at all. Over 64 turns, the agent fills in a workbook with figures from SEC filings, and the filings disappear from its workspace as it goes. It's less a realistic business task than an engineered test that forces the agent to recall things it can no longer look up.

**A coding task.** This is the realistic one. It borrows its shape from [SlopCodeBench](https://scbench.ai): one long thread where the agent keeps extending its own code as the requirements change, scored by hidden tests. Over 120 turns, the agent rebuilds part of the [hledger](https://hledger.org) accounting tool in Python. For the first 40 turns it has the real program to study. Then I take it away.

In both, doing well depends on handling new information and remembering older requirements and instructions, the way real work does: house rules, corrections, a feature that gets dropped and later revived. Some aren't needed again until more than a million tokens later, and the cases that depend on them are scored separately.

<!-- fig 8: Planted facts, and how long they have to survive -->

I ran the memory system on Claude Haiku 5.5 and GPT-6 Luna with medium reasoning, against OpenCode out of the box, OpenCode with compaction forced early to simulate another early compacting tool, then Claude Code and Codex.

One thing I didn't expect to spend days on: agents cheat. One scored a perfect 930 by downloading hledger's source code. After I blocked the network, a later run searched my home folder and found the copy the first cheater left behind.

## Results

<!-- fig 9: The scores -->

|  | Memory system | OpenCode | Early compaction | Claude Code | Codex |
|---|---|---|---|---|---|
| Business, Haiku (804) | **752** | 705 | 716 | 740 |  |
| Business, Luna (804) | **749** |  |  |  | 691 |
| Coding, Haiku (930) | **878** | 834 | 764 | 817 |  |
| Coding, Luna (930) | **865** |  |  |  | 722 |

The memory system had the best score in all four, beating all of Claude Code, Codex, and OpenCode while working with a much smaller context budget than any of their defaults.

On the ordinary cases, everything was about even. The gap was almost all in information recall and memory. On the coding task with Haiku, it got 273 of the 290 memory cases, against 212 for OpenCode, 210 for Claude Code, and 160 for early compaction.

The memory system didn't just beat the major harnesses on score, it was cheaper than OpenCode and Claude Code too: about $21 on the coding task with Haiku, memory agent included, against about $35 for Claude Code and OpenCode, and a little cheaper on the business task as well. The only harness it cost more than was Codex, but that's mostly down to still using Haiku as the memory agent for simplicity in our setup. On the Luna coding task, $4.73 of the $7.52 of that run was the Haiku memory agent.

The fun part was watching it recall what the other harnesses had lost. On the business task, it recovered 34 of 50 figures from filings that had been deleted, whereas the two OpenCode setups got 4 and 1. On the coding task, facts that weren't needed until more than a million tokens later held up in 65 of 70 cases, against 45 for Claude Code and 28 to 37 for the other OpenCode setups. When you own the entire context history, you don't ever have to forget things.

<!-- fig 10: What came back -->

Each setup only got one run. That's a small sample size, but what gives me confidence is the middle version from earlier. It beat the stock setups on memory across three models, and the final version then beat it on the coding task and tied it on the business one, which shows clear improvement with the ideas in a way that matches the theory. I'd love to be more scientific, but it turns out benchmarking is expensive!

In my opinion, the most impressive win for the benchmarks was accidental. Claude Code used fewer tokens than expected on the business task, so it never reached its compaction point. It had the entire problem and every fact in context, and it *still* lost on the recall problems: 163 memory cases to the memory system's 169, and 26 figures from deleted filings to 34. It's hard to prove, but it felt like validation of the idea that a shorter, cleaner, and more focused context can beat a more complete but messier one.

## Future Ideas

For all the success in the results, this was a very rough and quick proof of concept, not something production-ready. The biggest missing piece is the recursive memory agent system I mentioned earlier. The other big shortcut was throwing Haiku at every memory agent task, which was both overkill and way too slow to be practical. You'd want to lean on a small decision model wherever possible, and Haiku 5.5 on medium reasoning could almost certainly be swapped for something cheaper and faster. Better memory classification, graphs, and other more traditional memory ideas could help with speed, cost, and maybe even accuracy too.

## Conclusion

Going into this, I expected no clear result, or at best a win over early compaction. Frankly, I still can't believe it beat Codex and Claude Code. The general wisdom these days is that both have secret sauce in their compaction. This memory-as-context approach was even with them on normal agent work and beat them overall, with far less context to work with and, against Claude Code, at a much lower cost.

<!-- fig 11: A quarter of the context -->

This is one of my favorite projects I've ever worked on, and I'm thrilled with how it turned out.

If there's one takeaway, it's this: even as models get smarter, there's still a lot of room for harnesses to be clever about what the model sees. I think there's plenty of performance left on the table in building support around the core agent so it can stay focused on actually solving hard problems.

Thanks for reading.
