# Learning check

Five short questions to ask before and after play. They use situations the game never shows, so a student has to transfer the idea instead of recalling a screen. **Nobody has run this yet**, so the project makes no claim that baudtrail improves learning.

## How to run it

1. Give half the class Form A first and half Form B. Five minutes, no hints.
2. Play two runs on one seed and the `LABCALC` repair drill, block size lab and packet path drill ([classroom guide](classroom-guide.md)). Discuss the post-mortem ledger.
3. Give each student the other form. Swapping forms keeps one form being easier from looking like learning.
4. Score each answer 0, 1 or 2 with the key. Write only class totals in [playtests.md](playtests.md): no names, initials or individual scores.

A rise in the total shows this class did better after the lesson. It does not show that the game caused it. For that, compare with a class that spent the same time on another lesson. When pairing this check with a class-period card-exposure comparison (Issue #24), follow [docs/class-comparison.md](class-comparison.md) to retain these Form A / Form B class totals while tracking selective exposure, early failures and the 40-minute period budget.

## Form A

1. A computer receives a photo in blocks. The check for block 7 does not match. What does the receiver know, and what does it still not have?
2. A file is 10 blocks. Block 4 arrives damaged. What is the least the sender can send to finish the job? How many blocks were sent in all?
3. The receiver gets block 5 twice, and both copies are good. What probably happened, and what should it do?
4. A link carries 2400 bits each second. Each character takes 10 bits. How long do 4800 characters take?
5. You can send a video now for 5 dollars, or overnight for 1 dollar. Say when each choice is the better one.

## Form B

1. A game update arrives in blocks. The check for block 3 does not match. Has the check fixed anything? What has to happen next?
2. A file is 12 blocks. Blocks 2 and 9 arrive damaged. What is the least the sender can send to finish the job? How many blocks were sent in all?
3. A sender hears no reply about block 8, so it sends block 8 again. The receiver already has a good block 8. What should the receiver do, and why?
4. A link carries 9600 bits each second. Each character takes 10 bits. How long do 48000 characters take?
5. A clinic sends test results. One link is fast but often adds errors. The other is slow and clean. Say when each is the better choice.

## Key

Give 2 for the full idea, 1 for part of it.

| Q | Idea | Full answer |
|---|---|---|
| 1 | Finding is not repairing | The block is damaged. The check cannot fix it, so a clean copy must be sent |
| 2 | Resend only what broke | A: block 4 again, 11 in all. B: blocks 2 and 9 again, 14 in all |
| 3 | The reply can be lost too | Keep one copy and confirm it again. The first confirmation was probably lost |
| 4 | Speed, size and overhead | A: 20 seconds. B: 50 seconds |
| 5 | Trade-offs depend on need | Names a condition that favors each choice, such as a deadline, budget or cost of an error |

## Standards fit

From the [2026 CSTA PK-12 Computer Science Standards](https://csteachers.org/pk12standards/), checked against the published text on Dec 21, 2026. This is the project's own reading, not a CSTA endorsement.

| Standard | Where it is practiced | What is missing |
|---|---|---|
| MS-SYS-NT-34: "Model how information in a network is broken down into packets, transmitted between devices, and reassembled." | 16-block transfers, line noise and resends in the game; block planner, bits on the wire, repair drill, block size lab and packet path drill (out of order, one missing, resend by another path) in `LABCALC` | In the main game blocks travel in order over one call; only the drill shows separate paths |
| MS-SYS-NT-35: "Explain how the resilience of the internet depends on interconnected devices and their roles and functions within the network." | Packet path drill: a hub fails, and a second path helps only when it avoids that hub | Hubs are the only device shown. Routers, switches, clients and servers are not covered |
