# M5 acceptance follow-up

**19 December 2026 · Engineering verification by Codex · Human acceptance pending**

From a clean archive of [M5 on main](https://github.com/caglarsubas/shero/commit/6f7785136f2f91b73db8aa7bc4493c407aa45e1c), add only the two acceptance scripts and their package commands. The application, migrations, worker and dependencies were unchanged. Build `x1LjO5NXxMf-7WYiGv6qg` was shared by both runs. The [earlier clean build](../README.md) remains the evidence for the full regression suite.

1. **WebKit passed 5 of 5.** A synthetic member entered through the visible login. An unsent answer survived a portrait to landscape viewport change and back. An opted-in reflection reached ready. One corrected travel limit survived reload. A category-only safety report was saved during a service stop. After deletion, Back returned to the same review URL in a signed-out state. A second tab sharing the old session also received HTTP 401 for the profile. The safety report survived, one deletion reconciled and all five fake processors acknowledged. [Receipt](uat-webkit.json) · [Runner](../../../../../tests/acceptance-webkit.ts)
2. **Assigned-case contrast passed the supplemental check.** Chromium at 390 × 844 reproduced the three incomplete axe results. The selected message time, deadline and decision note had foreground `#61584f` and background `#faf7f2`. The calculated ratio was 6.51 to 1 at 16.2 px. The screenshot contained foreground and background pixels on all seven text fragments. Across 20,080 interior points, none was obscured or outside the expected color range. Escape returned focus to the opening control. The original axe flags remain recorded. [Screenshot](uat-contrast.png) · [Measurements](uat-contrast.json) · [Runner](../../../../../tests/acceptance-contrast.ts)
3. **Apple Simulator blocked at preflight.** Xcode was requested from Apple's Mac App Store. Local authentication was still pending at verification time. No installed Xcode, `simctl` or iOS runtime was found. No iOS Safari screenshot or simulated pass was substituted. The [guided test](../../../../../tests/ios.ts) still needs an installed runtime and an operator. Physical keyboards, VoiceOver, TalkBack, human comprehension and authorization remain separate.

## Reproduce

Use the [local setup](../../../../../README.md#verify-and-stop) with PostgreSQL and Playwright browsers installed. The test databases are marked synthetic and isolated from development. Execute these commands sequentially. The runners share port 33212 with the main browser suite.

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm build
pnpm test:acceptance
```

The commands write `.local/uat-webkit.json`, `.local/uat-contrast.json` and `.local/uat-contrast.png`. Review [the human session sheet](human.md) separately. Deployment, invitations, paid calls and approval remain outside these tests.
