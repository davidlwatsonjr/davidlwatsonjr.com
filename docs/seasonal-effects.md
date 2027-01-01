# Seasonal effects

The homepage and 404 page share a decorative, non-interactive canvas. Default
uses the visitor's local calendar on homepage load. The 404 template sets
`default_effect: rain` so even an arbitrary missing URL gets Rainfall on
holiday dates. Other pages have no canvas or effect selector.

| Settings order | Automatic dates | Preview query |
| --- | --- | --- |
| Default | Homepage schedule or 404 Rainfall | — |
| Confetti | Dec 31–Jan 1; five seconds | `?effect=confetti` |
| Spring petals | Mar 20–Apr 15 | `?effect=petals` |
| Fireflies | Jun 21–Jul 31; automatic only in effective dark theme, except July 4 | `?effect=fireflies` |
| Fireworks | Jul 4; five seconds | `?effect=fireworks` |
| Birthday celebration | Aug 28; five seconds | `?effect=birthday` |
| Autumn leaves | Oct 1–Nov 30, except Halloween and Thanksgiving | `?effect=leaves` |
| Halloween | Oct 31 | `?effect=halloween` |
| Thanksgiving harvest | Fourth Thursday of November | `?effect=thanksgiving` |
| Snowfall | Dec 1–Jan 6, except New Year | `?effect=snow` |
| Rainfall | 404 only, year-round | `?effect=rain` |
| None | Off | `?effect=none` |

A recognized URL preview takes precedence over the saved setting, which takes
precedence over the page default. Saved None disables both defaults.
An unknown query value is ignored. Explicit
choices are available year-round; previews do not overwrite stored preferences.
Reduced motion always suppresses animation. Hidden tabs pause it; choosing a
different effect cancels the old animation and removes its listeners and observer.

Birthday uses rising balloons and blue/white confetti; Halloween uses floating
jack-o'-lanterns and bats; Thanksgiving uses falling pumpkins, acorns and maple
leaves plus a turkey that crosses near the bottom once every 30 seconds.
Rainfall draws up to 96 short streaks and small expanding splash rings near
the bottom in one canvas stroke per frame. All effects are silent and decorative.

Run regression checks with `node --test _tests/*.test.cjs`. Before release, preview
each effect on the homepage and 404 in both themes at desktop and mobile sizes.
Check that Settings remains operable, reduced motion disables movement, switching
effects disposes of the previous animation, and other pages remain unaffected.

For 404 verification, request a missing path and confirm HTTP 404. Choose None,
reload, then append `?effect=rain`. Removing the preview should restore None.
Select Rainfall and visit the homepage to check persistence. Switch back to
Default and verify that only the missing page keeps raining. Test with reduced
motion enabled and disabled, and check that the home link remains usable.
