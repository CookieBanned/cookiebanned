# Work by other people inside CookieBanned

CookieBanned stands on the shoulders of people who gave their work away. Thank you.

## autoconsent, by DuckDuckGo

- What it does here: finds cookie banners and presses the "no" route.
- Version 19.6.0, from https://github.com/duckduckgo/autoconsent
- License: Mozilla Public License 2.0. The full text is in `LICENSE-MPL-2.0.txt`.
- Files: `autoconsent.js`, `autoconsent-worker.js`, `banner-rules.json`.
- What was changed: the engine's code is packed into one file and otherwise untouched. In the rules, notices that could only be accepted are hidden instead, and a few that could not be hidden safely were left out. The script that does this is `tools/make-banners.mjs`. The original rules are in the repository above.

## EasyList, EasyPrivacy, EasyList Cookie List and Fanboy's newsletter and notification lists

- What they do here: say which addresses belong to ads and trackers, and which boxes on a page are pop-ups.
- Made by the EasyList authors (https://easylist.to/).
- License: Creative Commons Attribution-ShareAlike 3.0 (https://creativecommons.org/licenses/by-sa/3.0/). The lists are also offered under the GNU GPL, version 3 or later.
- Files made from them: `rules_ads.json`, `rules_trackers.json`, `annoyances.css`, `cookiehide.css`, and everything in `lists/`. These files stay under the same Creative Commons license.
- What was changed: the lists were turned into the format Chrome uses, and rules Chrome cannot run were left out. The script that does this is `tools/make-lists.py`.

## Malware website list

- Not included in this folder. It is downloaded once a day if you leave that switch on.
- Data: URLhaus by abuse.ch (CC0), repackaged by the malware-filter project.

## Letters

All three are under the SIL Open Font License 1.1. The license texts are in `fonts/`.

- Bagel Fat One, copyright 2022 The Bagel Fat Project Authors (https://github.com/JAMO-TYPEFACE/BagelFat)
- Rubik, copyright 2015 The Rubik Project Authors (https://github.com/googlefonts/rubik)
- Dela Gothic One, copyright 2020 The Dela Gothic Project Authors (https://github.com/syakuzen/DelaGothic)

