# 05 — Authentication screens (T6.1)

**Status:** Approved by the owner on 2026-12-20 (acceptance criterion 3 of [#137](https://github.com/Akhere-G/job-finder/issues/137)). **Release:** V2. **Builds in:** T7.1 (sign-up, sign-in), T7.2 (password reset). **Mockup:** [`auth-mockups/index.html`](auth-mockups/index.html) — open in a browser; switch screen, state and width (320 px, 390 px, desktop) from the bar at the top. The bar is a review aid, not part of the design.

Follows design 02 (shared rules: one primary action per page, section-led layout), design 03 (form validation contract) and design 04 (copy principles, WCAG 2.2 AA). Tokens are the provisional ones in `app/globals.css` (D28); no new colours.

## 1 Decisions this design rests on

| Decision                                                                                         | Source                                                                        |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Sign-up needs a 16+ confirmation and links to the privacy notice                                 | D12, D38                                                                      |
| Email verification is sent but never blocks sign-in                                              | D33                                                                           |
| Google is linked only into an account whose email is verified; new accounts only from `/sign-up` | D38                                                                           |
| Auth endpoints use the V1 rate limiter; messages show the real wait                              | D38, D58, design 04 _Rate limited_                                            |
| Google-only users have no password                                                               | 09 §Security                                                                  |
| Routes are `/sign-up`, `/sign-in`, **`/forgot-password`** and `/reset-password`                  | Owner, 2026-12-20 (amends the single `/reset-password` route in the register) |
| Neutral duplicate-email message at sign-up (hints, does not confirm) while keeping D33           | Owner, 2026-12-20                                                             |
| Password rule: 8–128 characters, no composition rules, Show toggle, no "confirm" field           | Owner, 2026-12-20                                                             |

## 2 Shared layout

Every auth screen uses the same shell so moving between them never shifts the page.

```
RootLayout: SiteHeader (unchanged in V2; T7.3 adds Sign in / Get started)
  main#main-content
    div.site-content  max-w-120  py-8 sm:py-16        (page holder)
      h1                text-4xl leading-tight font-bold tracking-tight
      p.lede            text-muted  mb-7                (optional)
      form.card         grid gap-5 rounded-2xl border border-divider bg-surface p-4 sm:p-8
        banner          (form-level message, only when there is one)
        fields…
        primary button  full width, one per page
        separator "or"  (sign-up and sign-in only)
        Continue with Google  (outline, full width)
      p.below           text-sm text-muted, one link to the sibling screen
  SiteFooter
```

- **Reference followed:** `/search` (page holder, title, lede, card, field anatomy, hidden `role="alert"` summary, `noValidate`). Differences are deliberate: narrower column (`max-w-120`; search is `max-w-168`), full-width actions, and a title that stays `text-4xl` (the narrow column wraps at `sm:text-6xl`).
- **Reused as is:** `Button`, `Input`, `Field`, `FieldLabel`, `FieldDescription`, `FieldError`, `FieldSeparator` (the "or" divider already exists in `components/ui/field.tsx`), React Hook Form and Zod for validation, as in `SearchForm`.
- **New pieces (none exists yet; confirm at T7.1 where each lives):** `PasswordInput` (Input plus Show/Hide button), `GoogleButton`, a checkbox for the age confirmation, and `AuthForm` (named in the V2 plan). There is no `Checkbox` primitive today.
- **Buttons:** primary uses the family's `border-(--primary-border) px-6 font-semibold`; "Continue with Google" is `variant="outline"`; Show/Hide is outline, `size` default (44 px).
- **Tokens only:** error colour is `destructive`, hints `text-muted`, focus ring the existing `--focus`. Nothing hand-written.

## 3 Behaviour shared by every form

| Moment                    | Behaviour                                                                                                                                                                                                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empty                     | Labels visible; no placeholder text carries meaning; no errors shown.                                                                                                                                                                                                                                    |
| Typing                    | No validation on keystroke. Field errors clear when that field changes.                                                                                                                                                                                                                                  |
| Submit, invalid           | Validate all fields at once. Show one inline error per field, linked with `aria-describedby`, set `aria-invalid`. Move focus to the first invalid field. A visually hidden `role="alert"` region lists each message once (as `SearchForm` does), so the screen reader announces it without moving focus. |
| Submitting                | Button text becomes "Creating account…" / "Signing in…" / "Sending…" / "Saving…" with a spinner, `aria-disabled` and `aria-busy`. Fields become read-only (not disabled, so they stay readable). The spinner stops under reduced motion; the text still changes.                                         |
| Server error              | A form-level banner at the top of the card (`role="alert"`, left rule in the error colour, never colour alone). Typed email is kept. Password is cleared only on a failed sign-in. Focus goes to the first field that needs changing.                                                                    |
| Success                   | A `role="status"` panel replaces the form, focus moves to its heading or first action, and a redirect follows where the screen says so.                                                                                                                                                                  |
| Rate limited              | "Too many attempts. Try again in _n_ minutes." _n_ is the real remaining wait, never a fixed number.                                                                                                                                                                                                     |
| Network or server failure | "Couldn't reach BuzzScout. Check your connection and try again. What you typed is still here." (Design 03: errors keep the draft; never "Something went wrong".)                                                                                                                                         |

**Password field:** `autocomplete="new-password"` on sign-up and reset, `current-password` on sign-in. The Show/Hide button is a real `button` with `aria-pressed` and a visually hidden " password" suffix, so it reads "Show password, toggle button, not pressed". Paste is never blocked. Email field: `type="email"`, `inputmode="email"`, `autocapitalize="none"`, `spellcheck="false"`, `autocomplete="email"`.

## 4 Screens

### 4.1 Sign up — `/sign-up`

**Purpose:** create an account with email and password or Google. **Title:** "Create your account". **Lede:** "Save searches and track the roles you apply for. Searching never needs an account." (Variant when arriving from onboarding, D31: "Create an account to keep your answers.")

Order inside the card: banner (if any) → Email address → Password (hint "Use 8 to 128 characters.") → age confirmation → **Create account** → "or" → **Continue with Google**. Below the card: "Already have an account? Sign in".

Age confirmation: a native checkbox in a 44 px-high row. Label: "I confirm I am 16 or over. Privacy notice". The link opens `/privacy` in a new tab and says so to screen readers ("opens in a new tab") so typed values are never lost. Unticked by default.

| State                         | What shows                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empty                         | As above, nothing typed.                                                                                                                                                                                                                                                                                                                     |
| Typing                        | Same; the Show toggle works.                                                                                                                                                                                                                                                                                                                 |
| Submitting                    | "Creating account…", Google button also `aria-disabled`.                                                                                                                                                                                                                                                                                     |
| Error: fields                 | Email: "Enter your email address." or "Enter an email address like name@example.com." Password: "Enter a password." (empty) or "Use at least 8 characters." or "Use no more than 128 characters." Age: "Confirm you are 16 or over to create an account."                                                                                    |
| Error: email already used     | Banner: "We couldn't create an account with those details. If you already have one, **sign in** or **reset your password**." (see §6, open point 1)                                                                                                                                                                                          |
| Error: Google cancelled       | Banner: "Google sign-in was cancelled. Try again, or use your email and password."                                                                                                                                                                                                                                                           |
| Error: Google failed          | Banner: "Couldn't sign you in with Google. Try again, or use your email and password." (`access_denied` shows the cancelled copy; any other Google error shows this one). Refusing to link into an unverified account (D38, `account_not_linked`) shows the T6.3 copy from `lib/auth/messages.ts`: "Sign in with your password or reset it." |
| Error: rate limited / network | Shared copy (§3).                                                                                                                                                                                                                                                                                                                            |
| Success                       | Panel "Account created", "Taking you to your searches…", then "We've sent a verification email to _address_. You don't need to verify it to carry on." plus a Continue button. Redirect: validated `next`, else `/onboarding/complete` if an onboarding draft exists, else `/searches`.                                                      |

### 4.2 Sign in — `/sign-in`

**Title:** "Sign in". **Lede:** "Welcome back." (Variant when redirected from a protected page: "Sign in to continue.")

Order: banner → Email address → Password → right-aligned "Forgot your password?" link → **Sign in** → "or" → **Continue with Google**. Below: "New to BuzzScout? Create an account".

| State                            | What shows                                                                                                                                                                                                                                            |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empty / typing / submitting      | As §3. Button "Signing in…".                                                                                                                                                                                                                          |
| Error: fields                    | Email: "Enter your email address." / "Enter an email address like name@example.com." Password: "Enter your password."                                                                                                                                 |
| Error: wrong password            | Banner: "Email or password is incorrect. Check them and try again, or **reset your password**." Used identically for an unknown email, a wrong password and a Google-only account trying a password. Email kept, password cleared, focus on password. |
| Error: Google cancelled / failed | Same two messages as sign-up.                                                                                                                                                                                                                         |
| Error: rate limited / network    | Shared copy.                                                                                                                                                                                                                                          |
| Success                          | Panel "Signed in", "Taking you to your searches…". Redirect: validated `next`, else `/searches`; first sign-in with no profile and no draft goes once to `/onboarding` (T7.3).                                                                        |

### 4.3 Forgotten password — `/forgot-password`

**Title:** "Reset your password". **Lede:** "Enter the email address you signed up with." Field hint: "We'll send a reset link to this address if it has an account." Button: **Send reset link**. Below: "Back to sign in".

| State                         | What shows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empty / typing                | One field.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Submitting                    | "Sending…".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Error: field                  | "Enter your email address." / "Enter an email address like name@example.com."                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Error: rate limited / network | Shared copy.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Success                       | Same screen for every address, registered or not. Title "Check your email". Body: "If an account exists for _address_, we've sent a link to reset its password. The link works once and expires in 1 hour." Second line: "Nothing there? Check your spam folder. If you signed up with Google, you don't have a password to reset. Continue with Google on the sign-in page instead." Actions: "Use a different email" (returns to the form with the address kept), "Back to sign in". Focus moves to the title. |

The 1-hour expiry is Better Auth's default; confirm it in T6.3 and change the copy if it differs.

### 4.4 Set new password — `/reset-password?token=…`

**Title:** "Set a new password". **Lede:** "Choose a password you don't use anywhere else." One field "New password" (hint "Use 8 to 128 characters.", Show toggle), button **Set new password**. No "confirm password" field: Show covers typo checking with less typing on a phone.

| State                       | What shows                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Empty / typing / submitting | As §3. Button "Saving…".                                                                                                                                                                                                                                                                                                                                           |
| Error: weak                 | "Use at least 8 characters." / "Use no more than 128 characters."                                                                                                                                                                                                                                                                                                  |
| Error: link expired or used | Replaces the form. Title "This link has expired". Body: "This reset link has expired or has already been used. Request a new one to carry on." Button **Request a new link** (`/forgot-password`), link "Back to sign in". Shown on arrival when the token is missing, expired, used or malformed, and also if it fails on submit. All cases use this one message. |
| Error: network              | Shared copy.                                                                                                                                                                                                                                                                                                                                                       |
| Success                     | Title "Password changed". "Your password has been changed. We've signed you out on other devices." Button **Sign in**. The person is not signed in automatically.                                                                                                                                                                                                  |

## 5 Copy catalogue

Sentence case, plain, no blame, no bee puns in errors (design 04: clarity over charm). Straight quotes in the table; the build uses typographic apostrophes.

| Key                          | Copy                                                                                                       |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- |
| email required               | Enter your email address.                                                                                  |
| email invalid                | Enter an email address like name@example.com.                                                              |
| password required (sign-in)  | Enter your password.                                                                                       |
| password required (new)      | Enter a password.                                                                                          |
| password too short           | Use at least 8 characters.                                                                                 |
| password too long            | Use no more than 128 characters.                                                                           |
| age required                 | Confirm you are 16 or over to create an account.                                                           |
| wrong credentials            | Email or password is incorrect. Check them and try again, or reset your password.                          |
| email already used (sign-up) | We couldn't create an account with those details. If you already have one, sign in or reset your password. |
| Google cancelled             | Google sign-in was cancelled. Try again, or use your email and password.                                   |
| Google failed                | Couldn't sign you in with Google. Try again, or use your email and password.                               |
| link expired or used         | This reset link has expired or has already been used. Request a new one to carry on.                       |
| rate limited                 | Too many attempts. Try again in _n_ minutes.                                                               |
| network or server            | Couldn't reach BuzzScout. Check your connection and try again. What you typed is still here.               |

**Never reveals registration (AC 2):** sign-in, forgot-password and reset use the same copy and the same screen for known and unknown addresses. The one exception is sign-up, see open point 1.

## 6 Open points for the owner

1. **Duplicate email at sign-up (needs your sign-off).** Because verification does not block sign-in (D33), a sign-up with an existing address cannot show the same success screen as a new one. The approved compromise is the neutral message above. It is not fully non-revealing: someone who tries an address and gets it can infer an account exists. Making it fully non-revealing means requiring verification before first sign-in, which amends D33. Mitigation either way: the D38 sign-up rate limit.
2. **Reset link lifetime.** 1 hour assumed (see 4.3).
3. **Google button.** Uses Google's multicolour "G" on a light button, per Google's branding rules; the logo is the only non-token colour on the screens.
4. **Checkbox, PasswordInput, GoogleButton, AuthForm** are new pieces; where they live is a T7.1 decision.

## 7 Accessibility checklist (design 04 §03–04)

Reviewed against the mockup at 320, 390 and desktop widths; assistive-technology checks happen with the built pages in T7.1/T7.2 Playwright + axe.

| Requirement                           | Design provision                                                                                                                                                                                        |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One `h1`, ordered headings            | Title is the only `h1`; success/expired panels reuse it as the new title, no `h2` skipped.                                                                                                              |
| Labelled controls, errors linked      | Every input has a visible `label`; hints and errors tied with `aria-describedby`; `aria-invalid` on the field.                                                                                          |
| Errors announced without moving focus | Hidden `role="alert"` summary; banners are `role="alert"`; success panels `role="status"`.                                                                                                              |
| Not colour alone                      | Errors have text, a left rule on banners and an `aria-invalid` ring plus message on fields.                                                                                                             |
| Targets ≥ 44 px                       | All buttons, inputs, links and the checkbox row are 44 px high (verified in the mockup at 320 px: no control under 44 px).                                                                              |
| Focus                                 | Existing 3 px `--focus` outline on every control; focus moved on error and success as described.                                                                                                        |
| Reflow 320 px / zoom 400%             | Single column, no horizontal scroll in any of the 32 screen/state combinations (verified in the mockup at 320 px).                                                                                      |
| Reduced motion                        | Spinner stops; the busy label still changes.                                                                                                                                                            |
| Keyboard                              | Natural DOM order: fields → primary → Google → sibling link. Show toggle and the Privacy link are reachable and operable; nothing hover-only.                                                           |
| Contrast                              | Only existing token pairs are used (`foreground`/`muted`/`destructive` on `surface`/`background`, primary button text `foreground` on `primary`). A numeric contrast check is part of the T7.1 axe run. |
| Privacy                               | Reset page sets `referrer: no-referrer` and `robots: noindex`; tokens are never logged (09 §Security). All four pages are `noindex`.                                                                    |

## 8 Document changes this design implies

- `docs/implementation/README.md` route table (line 113) and `03_UI_UX_Design_Specification.md` (line 27): add `/forgot-password`; point the UI spec's "to design" cell at this file. Applied with this design.
- `docs/plans/v2-sprint-plan.md` line 97 route list: add `/forgot-password`.
- T7.2 ("Forgot password page", "Set-new-password page") already matches the two routes.
