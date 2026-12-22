# Lanes (base 98d4016, all started 2026-12-22T12:36Z)
| lane | thread | branch | PR target | state | waits for |
|---|---|---|---|---|---|
| isle-ground | mcp:launch:59c12efb3a7397aeb9e70ff2cca5e97974cd5575d3983a0225260629a2c24bd0 | game/isle-ground | game/four-fires | started | nothing |
| isle-cast | mcp:launch:033ab556a95511236766fedde1d296bf42ea3fc55c4c2aa1c9af31f2cc37e078 | game/isle-cast | game/isle-ground | started: Stone Watcher first | nothing |
| isle-powers | mcp:launch:bb3b5050049a8d5516d39c020a5a14ee768dd2f11b9bff44c7c9a566e06d6ce6 | game/isle-powers | game/isle-ground | parked | go: contract commit of isle-ground |
| isle-toys | mcp:launch:93feb6ea2e63249e40582aa7bacc5e8d8322a2090ca6adb1f7c4538c128ae0d2 | game/isle-toys | game/isle-powers | parked | go: isle-powers implementation head |
| isle-talk | mcp:launch:6bb580ffdb1b5f1547e2dd8ed85093f4a08bb7f74b8254a9996620160d6b4506 | game/isle-talk | game/isle-toys | parked | go: isle-toys head and the prologue's story |
| isle-meadow | mcp:launch:269d224e21e1688e7cc673590c1619adf1f2d584e580eb0fb04c9ed616c8fb62 | game/isle-meadow | game/isle-talk | parked | go: slices 1-5 and the whole prologue |

After the author's yes to the meadow: isle-hearth, isle-cast-2, isle-forest, isle-hunt, isle-cave, isle-shore, isle-summit, isle-hour.

Notes
- 2026-12-22T12:36Z design gate: ran: codex newest-sol high, five parts, all REFINE; folded into openspec/changes/four-fires/build.md.
- When the Stone Watcher's sheet comes: show it to the author.
- Tripo of this run so far: 0 credits; cap 2070, isle-cast 870.
