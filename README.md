<p align="center">
  <img src="apps/finance/assets/images/icon.png" width="104" alt="Pennyfield app icon: a white P whose bowl is a coin, on black" />
</p>

<h1 align="center">Pennyfield</h1>

<p align="center">
  <b>A calm, private money tracker for iPhone and Android. Add a payment in two taps, see where it went, and keep every number on your phone.</b><br />
  <sub>No account, no bank login, no ads, no servers.</sub>
</p>

<p align="center">
  <a href="https://github.com/thenetaji/pennyfield/releases/latest"><img alt="Download for iPhone" src="https://img.shields.io/badge/Download-iPhone-111111?style=for-the-badge&logo=apple&logoColor=white" /></a>
  <a href="https://github.com/thenetaji/pennyfield/releases/latest"><img alt="Download for Android" src="https://img.shields.io/badge/Download-Android-111111?style=for-the-badge&logo=android&logoColor=white" /></a>
</p>

<p align="center">
  <a href="https://github.com/thenetaji/pennyfield/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/thenetaji/pennyfield?label=version&color=555555" /></a>
  <a href="LICENSE"><img alt="Licence GPL-3.0" src="https://img.shields.io/badge/licence-GPL--3.0-555555" /></a>
  <img alt="Your data stays on your phone" src="https://img.shields.io/badge/data-on%20your%20phone-555555" />
  <img alt="No ads, no tracking" src="https://img.shields.io/badge/ads-none-555555" />
</p>

<p align="center">
  <img src="docs/images/hero.png" alt="Pennyfield on iPhone: Home, Activity, Insights and the Add sheet" />
</p>

## What it does

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/images/home.png" width="240" alt="Home" /><br /><b>One look and you know</b><br /><sub>What you spent this month, what's coming up, and every account and pocket.</sub></td>
    <td align="center" width="33%"><img src="docs/images/add.png" width="240" alt="Add a payment" /><br /><b>Two taps to add</b><br /><sub>A keypad that does sums. It remembers titles, so "Coffee" fills in the category and account.</sub></td>
    <td align="center" width="33%"><img src="docs/images/activity.png" width="240" alt="Activity" /><br /><b>Every payment, by day</b><br /><sub>Search by name or amount, filter, group by merchant, swipe to delete with undo.</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/insights.png" width="240" alt="Insights" /><br /><b>Where the money went</b><br /><sub>Week, month, year or any range. Spending above your usual is called out.</sub></td>
    <td align="center"><img src="docs/images/budgets.png" width="240" alt="Budgets" /><br /><b>Budgets that keep pace</b><br /><sub>One overall limit or one per category, with a pace line that shows if you're ahead.</sub></td>
    <td align="center"><img src="docs/images/investments.png" width="240" alt="Investments" /><br /><b>Savings that grow</b><br /><sub>Fixed deposits, bonds and treasury bills, with real yearly returns and tax by year.</sub></td>
  </tr>
</table>

Also:

- **Bills and salary** that post themselves, and **subscriptions** in one list.
- **Splits** across categories, **transfers** between accounts, and **many currencies** with your own rates.
- **People:** money you lent or borrowed, and who still owes what.
- **Auto top-up:** spending from a card or wallet first moves the money from your main account, so balances stay right.
- **Monthly recap** and **year in review**, a **money map** of your spending, and **What if** to forecast your balance.
- **Ask:** questions about your money, answered on the iPhone by Apple Intelligence (iOS 26). Add your own free Gemini key for harder questions, for Android, and to read statements and photos.
- **Receipts:** attach a photo to any entry.
- **iPhone extras:** a Home Screen widget, an Add button for Control Center and the Action Button, and Siri.
- **Your look:** dark only and monochrome, with six app icons to pick from.

## Install

Get the files from the [latest release](https://github.com/thenetaji/pennyfield/releases/latest).

### iPhone

Pennyfield isn't on the App Store. Install the `.ipa` with [SideStore](https://sidestore.io), which signs it on your phone with a free Apple ID:

1. Set up SideStore once, with a computer ([guide](https://docs.sidestore.io/docs/installation/prerequisites)).
2. Download `Pennyfield-<version>.ipa` to your iPhone.
3. In SideStore, open **My Apps**, tap **+** and choose the file.
4. Turn on **Background Refresh** in SideStore. A free Apple ID signs apps for 7 days, and SideStore renews them for you.

[apps/finance/docs/SIDELOAD.md](apps/finance/docs/SIDELOAD.md) has the details.

### Android

1. Download `Pennyfield-<version>.apk` and open it.
2. If Android asks, allow your browser to **install unknown apps**.
3. If Play Protect warns you, tap **More details → Install anyway**.

### Updates

Small updates arrive on their own the next time you open the app. A new install is needed only when the release notes say so. Your data stays either way.

## Your data

- **Everything stays on your phone,** in a local database. There is no Pennyfield account or server.
- **Backups are yours.** **Settings → Backup** saves a file once a day to a folder you pick (iCloud Drive, Google Drive or On My iPhone), and keeps one for each of the last 8 weeks. **Restore from file** brings it all back, on any phone.
- **Moving in?** Import a CSV from Dime, Cashew or a spreadsheet. **Export CSV** takes everything out.
- **Lock it** with Face ID. The app also hides its screen in the app switcher.
- **What goes online:** checking for an update asks Expo's servers, which see your IP address, platform and app version. If you add a Gemini key, Ask sends your question and the entries it needs to Google. Nothing else leaves the phone.

<details>
<summary><b>For developers</b></summary>

Pennyfield is an Expo app (SDK 57, React Native 0.86) in a pnpm monorepo:

| Folder | What's inside |
| --- | --- |
| `apps/finance` | The app: screens (expo-router), SQLite with Drizzle, the widget (`targets/`), the logo (`assets/logo`). |
| `packages/theme`, `ui`, `icons`, `motion` | The dark monochrome kit, also published on its own as [thenetaji/ui](https://github.com/thenetaji/ui). |
| `packages/charts`, `money`, `dates`, `data` | Skia charts, integer money, calendar maths and data helpers. |
| `tooling` | The screenshot and end-to-end harness. |

```sh
pnpm install
pnpm dev:finance            # Expo dev server
pnpm verify                 # typecheck, lint, tests and an iOS bundle
pnpm screenshots --app finance
```

[docs/DEV.md](docs/DEV.md) covers commands and layout, and [docs/CONVENTIONS.md](docs/CONVENTIONS.md) the rules. App docs are in [apps/finance/docs](apps/finance/docs), and what changed is in the [changelog](apps/finance/CHANGELOG.md).

Flow, the music player that started here, is now [Pawse](https://github.com/thenetaji/pawse-music). `sources/` stays so older Flow installs keep updating.

</details>

## Licence

Pennyfield is free and open source under the [GPL-3.0](LICENSE). You can use, study, change and share it; if you share a changed version, share its source under the same licence.

## Thanks

Pennyfield learned from [Dime](https://github.com/rarfell/dimeApp) and [Cashew](https://github.com/jameskokoska/Cashew); no code is taken from either. Icons come from [Phosphor](https://phosphoricons.com) and [Lucide](https://lucide.dev).

<p align="center"><sub>Made by <a href="https://github.com/thenetaji">thenetaji</a></sub></p>
