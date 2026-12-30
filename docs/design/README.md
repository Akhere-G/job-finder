# BuzzScout design documents

**Status:** Canonical. The Markdown files here replace the original `.docx` files for all decisions. Release scope (V1–V5) comes from the [implementation roadmap](../implementation/06_Implementation_Roadmap.md).

| File                                                 | Contents                                                                                                    |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `02_Screen_Design_Specification.md`                  | Screen-by-screen requirements, states and acceptance criteria                                               |
| `03_UX_Flows_and_Interaction_Rules.md`               | Journeys, state machines, component interaction contracts                                                   |
| `04_Content_Accessibility_and_QA.md`                 | Voice and copy, accessibility baseline, QA checklists                                                       |
| `05_Auth_Screens.md`                                 | Sign-up, sign-in and password reset screens (T6.1; approved). Clickable mockup in `auth-mockups/index.html` |
| `*.docx`                                             | Original issued versions (21 November 2026). Superseded; kept for history                                   |
| `../implementation/02_…docx`, `03_…docx`, `04_…docx` | Byte-identical copies of the originals above; superseded                                                    |

There is no design document 01; brand tokens and the SVG logo are still to be supplied (D28).

## Mockup map

Sample companies, salaries, percentages, growth rates, charts and activity in the mockups are invented. They show layout and visual language only.

| No. | Screen        | File                                          | Journey                                      | Route                         |
| --- | ------------- | --------------------------------------------- | -------------------------------------------- | ----------------------------- |
| 01  | Landing       | `ChatGPT Image Nov 23, 2026, 10_09_05 PM.png` | Guest                                        | `/`                           |
| 02  | Signals       | `ChatGPT Image Nov 23, 2026, 10_09_08 PM.png` | Guest results and account Signals            | `/jobs`, `/signals`           |
| 03  | Role detail   | `ChatGPT Image Nov 23, 2026, 10_09_11 PM.png` | Guest                                        | `/jobs/[jobId]`               |
| 04  | Alerts        | `ChatGPT Image Nov 23, 2026, 10_09_14 PM.png` | Account email digests and preferences        | `/notifications`, `/settings` |
| 05  | Saved         | `ChatGPT Image Nov 23, 2026, 10_09_17 PM.png` | Guest browser saves and account Applications | `/saved`, `/applications`     |
| 06  | Companies     | `ChatGPT Image Nov 23, 2026, 10_09_21 PM.png` | Not built (D18)                              | —                             |
| 07  | Preferences   | `ChatGPT Image Nov 23, 2026, 10_09_25 PM.png` | Account                                      | `/searches/[searchId]`        |
| 08  | Onboarding    | `ChatGPT Image Nov 23, 2026, 10_09_28 PM.png` | Guest search form and four-step onboarding   | `/search`, `/onboarding`      |
| 09  | All caught up | `ChatGPT Image Nov 23, 2026, 10_09_32 PM.png` | Account                                      | `/signals`                    |

## Elements in the mockups that are not built

Match percentages and hexagon badges (D17), activity charts, "Your activity this week", company growth figures and trends, suggested companies, recruiting timelines, testimonials, web push and custom send times.
