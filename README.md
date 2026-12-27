# CookieBanned

![A cookie in sunglasses at the door of a nightclub called "your browser", throwing out a cookie banner](pictures/door.jpg)

**Cookie banner? Cookie banned.**

A doorman for your browser. He says no to cookie banners, throws out ads, trackers and pop-ups, stops you at the door of dangerous websites, and grades every site from A to F. Free, no account, and nothing you do is sent anywhere.

![The CookieBanned window with a grade F, a list of what was stopped, and the buttons Kick it out and Pause](pictures/popup.png)

## Install it (about a minute)

1. Download this folder and unzip it.
2. Open `chrome://extensions` in Chrome.
3. Switch on **Developer mode**, top right.
4. Press **Load unpacked** and choose the folder that has `manifest.json` in it.
5. Click the puzzle piece in Chrome's toolbar and pin CookieBanned.

It needs Chrome 120 or newer, on a computer. Chrome on phones cannot run extensions.

## What he does

| | |
| --- | --- |
| **Cookie banners** | Presses "reject" or "only necessary". He knows about 2,000 kinds of banner and takes a second look at the ones he has never met. He never presses "accept". You can also choose "Clean pages" (says no if he can, hides what is left) or "Just hide it". |
| **Ads and trackers** | About 100,000 addresses from the EasyList project, blocked by Chrome before they load. The number on his icon counts only requests that were really stopped. |
| **Newsletter pop-ups** | Hidden, and the page scrolls again. Boxes you opened yourself are left alone. |
| **"Allow notifications?"** | Refused, and so is the "Sign in with Google" box, unless you clicked something first. |
| **YouTube ads** | Muted, fast-forwarded and skipped. Nothing on YouTube is blocked, because that breaks the player. |
| **"Turn off your ad blocker" walls** | Taken down so you can keep reading. |
| **Dangerous websites** | A stop page for look-alikes (paypa1.com) and for sites on a public malware list. On from the start, with a switch for everywhere and one for each website. |
| **Tab peeking** | Websites are told you never left the tab. |
| **Links** | Tracking tags like `utm_source` and `fbclid` are cut off before the page loads. |
| **"Do not sell my data"** | Sends the Global Privacy Control signal to every website. |
| **Grade** | A to F, with the reasons, and who was at the door. |
| **Weekly report** | Your numbers, the biggest pests, and a picture to share. |

**Kick it out** (`Alt+Shift+K`) removes whatever is covering the page and remembers it. **Pause** (`Alt+Shift+P`) lets everything back in for five minutes when a page looks broken.

A paid Pro version with extra tools is planned for the Chrome Web Store. None of its code is here, and nothing here is locked.

## What he can't do

- Catch everything. Some banners, ads and pop-ups will get past him. Kick them out, then press **Report a miss** so he learns.
- Promise a website is safe. He looks at the address and at a public list, so he can be wrong both ways. Chrome's own Safe Browsing keeps working next to him.
- Win against YouTube forever. YouTube changes often, and then the skipping needs an update. YouTube also says that ad blockers are against its rules, so there is a switch for it in Settings.
- Make you invisible. A grade is an estimate based on the trackers he recognises.

## How the grade works

A page starts with 100 points. Each ad tracker costs 7, each session recorder 10, each social media tracker 4 and each analytics tracker 3. No encryption costs 25. A is 90 or more, B is 75, C is 60, D is 40, and anything lower is an F.

## Privacy

Everything stays on your computer. The only thing he downloads by himself is the malware list, once a day, and you can switch that off. The details are in [PRIVACY.md](PRIVACY.md).

## For people who like to look inside

There is no build step and no hidden code: what you see is what runs. Settings you can change are in `config.js`.

| Files | Job |
| --- | --- |
| `background.js`, `bg-banners.js`, `bg-safety.js` | The brain: counting, grades, pausing, the malware list |
| `banners.js`, `third_party/` | Cookie banners |
| `annoyances.js`, `doorbell.js`, `antiadblock.js`, `ytskip.js`, `tabguard.js` | Pop-ups, uninvited requests, ad blocker walls, YouTube, tab peeking |
| `rules_*.json`, `lists/`, `stubs/` | The block lists, and harmless stand-ins for scripts that pages break without |
| `safety-core.js`, `safety.js`, `warning.*` | Look-alike checks and the stop page |
| `popup.*`, `report.*`, `welcome.*`, `cast.js`, `door.js`, `flyer.js` | Everything you see, including the drawings |

## Credits

Cookie banner engine by DuckDuckGo (MPL 2.0). Block lists by the EasyList authors (CC BY-SA 3.0). Malware data by URLhaus (CC0). Fonts under the SIL Open Font License. The full list is in [third_party/LICENSES.md](third_party/LICENSES.md).

Everything else, so my own code, the name and the drawings, is © 2026 CookieBanned. You are welcome to read it, run it and learn from it. Please ask me before you put it in something of your own.

CookieBanned is not connected to, or approved by, Google, YouTube, DuckDuckGo, EasyList or any other company or project named here. Their names belong to them and are only used to say who is meant. It comes as it is, without any guarantee.

Does something in here use your work or say something wrong about you? Open an issue and I will fix it.
