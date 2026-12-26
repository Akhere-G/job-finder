# Logo and Scout redesign

Source art for the logo and Scout. The app draws them inline: `BeeMark` (`components/ui/bee-mark.tsx`), `ScoutIllustration` (`components/ui/scout-illustration.tsx`) and the favicon `app/icon.svg`.

![Overview](overview.png)

## Logo

A bold B that is also a bee: two stripes, antennae and a face in the top bowl. The wordmark is BUZZSCOUT in spaced capitals.

| File                  | Use                                            |
| --------------------- | ---------------------------------------------- |
| `logo-mark`           | The B on its own                               |
| `logo-lockup`         | Header logo                                    |
| `logo-lockup-on-gold` | On the gold footer bar                         |
| `logo-lockup-mono`    | On dark backgrounds                            |
| `logo-favicon`        | Browser tab icon, no face, for 32 px and below |

## Scout

A round bee in the same four moods as `ScoutMood` today.

| File              | Use          |
| ----------------- | ------------ |
| `scout-rest`      | Empty states |
| `scout-happy`     | Success      |
| `scout-searching` | Loading      |
| `scout-worried`   | Errors       |

Every image is an SVG with a PNG at twice the size. The colours are the BuzzScout tokens in `app/globals.css`.
