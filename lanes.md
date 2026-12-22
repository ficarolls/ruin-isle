# Lanes (base e3eeb65, all started 2026-12-22T06:38Z)
| lane | thread | branch | PR target | state | waits for |
|---|---|---|---|---|---|
| horde | mcp:launch:a181667a020ae080864a9fb7e6de6efb3c3bd8fa452d6f7fade1b02a2e5dcbf4 | game/horde | game/last-keeper | rules + place at 1355b0d, PR #48; husk model, instancing, phone test next | nothing |
| keeper | mcp:launch:4e9e0054574030a114b7705386af595ba6c5b924ee038eb34a1bdc9ba049e88b | game/keeper | game/horde | implementing; told to restack onto 1355b0d | nothing |
| vigil-world | mcp:launch:9e763c772f6d20ac9d68cd71d5d39d566d602606b2bbb22729c754b62c8fd911 | game/vigil-world | game/keeper | parked | go (a free slot + horde head) |
| vigil-duels | mcp:launch:af2c1c8bbf9055195eedac28b0780e915de36e9293ef46a97069ec5febfc1b95 | game/vigil-duels | game/vigil-world | parked | go (keeper + world heads) |
| story | mcp:launch:e2da874cd0c63fb5369bb3e88942798d18dd0f73670718758594d2e2f9b4f922 | game/last-keeper-story | game/vigil-duels | parked | go (duels head) |
