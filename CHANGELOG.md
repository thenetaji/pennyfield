# Changelog

All notable changes to Pennyfield. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

- **Tag groups:** put tags that answer one question into a named group, like who a payment was for or which project it belongs to. A group can allow one tag per entry or several, and can give new entries a starting tag. Manage groups from **Tags**; the tag picker shows one section per group. Nothing is set up by default.
- **Insights drill-down:** tap a row to go one level down (business or personal, then group, then category), with a breadcrumb to step back up. Any tag group can be the breakdown too.
- **Split by:** split every row of a breakdown by a second dimension (business or personal, account, or a tag group) to see, for example, how each category divides between the tags of a group.
- **Change them all:** rename an entry, or change its category or tags, and Pennyfield offers the same change for every other entry with that name, with Undo. Bank messages use your name from then on.
- **Faster entry:** the note sits right under the name, with your earlier notes for that shop one tap away. A name you've used before fills its category and tags. Save sits above the keyboard.
- **Bond holidays:** interest due on a weekend or public holiday is now expected, and added to your account, on the next working day. Principal is expected on the working day before.
- **Saved views:** save the current breakdown, drill-down, split and filters, and open it again from the top of the breakdown card.
- **Insights, All time:** shorter and clearer. It shows what is left, each year, where the money went, every month on one chart, and who you paid most. Tap a year to open it.

### Fixed
- **Update check:** About now finds new Pennyfield releases again. It was still looking for the old release names.
- **Bond payments:** one paid a day or two early, or a few rupees off the schedule, no longer leaves a second copy waiting, and importing a bond report no longer adds it again. A payment saved without an account now says so.
- **Bank messages:** a Shortcut now fills the amount even when the message isn't URL encoded or holds a web address. Indian Bank, IPPB and Airtel Payments Bank alerts are read, the account is found by bank name, and UPI names no longer carry the part after @.
- **Insights, business or personal:** the breakdown now follows an entry's own business or personal choice, like Home already did, instead of only its category's.

## [0.10.5] - 2026-12-19

- **Bond reports:** review holdings grouped by provider. Import paid interest and withholding separately from future cashflows. Add matching payout or holdings reports to bonds already in Pennyfield.
- **iPhone sharing:** share reports to Pennyfield, tap **Done**, and open the app to review the saved files.

### Fixed
- **Bond report import:** Stable Bonds reports now parse even when title or metadata rows sit above the column header, dates use day-first or include a time, or column labels drop unit suffixes. Every Stable export is understood and merged per ISIN: investment report (buys, sells and payouts), holdings, upcoming cashflow, interest and payout, capital gains, and per-bond cashflow reports. Wint Wealth master reports also read the sell report, and files are recognised without "Wint" in the filename. The review screen now has **Add reports** to pick the remaining files together, so a share that only brings in one file is recoverable in-app; if one picked file cannot be opened, the readable files still import and the failing filename is shown.
- **Investment wording and guidance:** cleaned up the investment screens so labels and helpers are shorter and more professional ("Maturity date", "Principal", "Record payment", "Payment schedule"). Added info buttons beside options in the investment, payment and tax forms so each term can be checked in place; Fixed Deposits no longer show a Sale payment type.

## [0.10.4] - 2026-12-19

### Fixed
- **iOS build:** the share extension and app now find the signed app group from the embedded provisioning profile (and `ALTAppGroups`) without the unavailable `SecTask` API, so the sideloaded iOS build compiles and shared reports can reach the app.

## [0.10.3] - 2026-12-19

### Fixed
- **Insights, All time:** with Archive on, All time now starts after the archive instead of listing archived financial years with 0. Its monthly pace counts from that start, and picking an archived year directly still shows it.

## [0.10.2] - 2026-12-19

### Fixed
- Sharing a report no longer closes the share sheet after "Saving report…" on sideloaded installs. SideStore and AltStore rename app groups for your signing team, so the share extension now reads the effective group from its entitlements and provisioning profile instead of the name baked in at build time.

## [0.10.1] - 2026-12-19

### Fixed
- Sharing an Excel or CSV bond report to Pennyfield now shows a "Report saved" sheet instead of a blank blurred screen, and the report opens in the review screen the next time Pennyfield is opened or brought to the front.

## 0.9.0 update - 2026-12-15

### Changed
- Setup asks for your currency, with no opening balance to enter. The shorter introduction uses everyday examples and opens your first transaction.
- Adding a transaction keeps amount, description, category, account and date up front. Notes, tags, receipts, repeat and split are under Add details. Fields scroll above the Android keyboard, with the existing iOS keyboard handling retained.
- Accounts has Check balances, with an optional monthly reminder. Each difference is recorded as one adjustment in that account’s currency.
- Pin transactions as favourites from Activity, or reuse suggestions based on repeated entries.
- By year shows which categories increased most in average monthly spending. Bank message entry supports Indian INR alerts, with paste and review on both platforms and Shortcuts instructions on iOS.
- **Insights, All time:** calmer, in white and grey; red only when more went out than came in. Saved shows its share of income and a monthly figure, and Came in and Went out each show theirs.
- **By year:** each year says how many months it covers ("6 months", "9 months so far") and what came in and went out a month, so a part year compares fairly with a full one.
- **Add sheet:** Expense, Income, Transfer and Lend have their colours back: coral, green, blue and amber on the tab, the amount and the Save key.

## [0.9.0] - 2026-12-12

### Changed
- **A new look:** dark only, in black, white and greys. Cards are frosted glass on true black, numbers are larger, and labels are in sentence case. Green and red appear only on money in and out.
- **A new app icon,** a P whose bowl is a coin. **Settings → Icons → App icon** has five more: Receipt, Field, Trend, Glass and Stack.
- **Home is shorter:** this month's spending, Recent, Upcoming bills, Accounts and Pocket money. Edit Home brings back the other sections.
- **Activity:** "By merchant" is now a chip next to the filters.
- **Insights:** one row to change the period (tap the title for Week, Month, Year, All time or Custom), and Spent leads, with Earned and Net under it.
- On iOS 26 the tab bar shrinks while you scroll down.

### Removed
- The theme, colour and look choices. Settings keeps the category icon style, Tile or Line.

### Fixed
- **Selling a bond early:** "Sold or fully paid back" asks for the sale amount, so a bond sold before maturity shows its real gain or loss instead of the whole amount as a loss. For one already closed, open Edit and enter what you got.

## 0.8.0 update - 2026-11-23

### Added
- **Bond payout schedules:** set the first payout date (for bonds that pay on the 1st of each month, say), the interest per payout and the amount back at maturity, copied from the platform. Expected interest, gain, Coming up and TDS warnings then match the issuer's numbers.
- **Payout schedule:** on an investment, check every expected payout and change any date or amount to match the platform's schedule exactly, or go back to the calculated one.
- Each investment shows its expected gain, including any difference between the redemption value and what you paid. Bonds show the rate as Yield (YTM).

## [0.8.0] - 2026-11-23

### Added
- **Automatic backup:** Settings, Backup & sync, Automatic backup. Pick a folder once (iCloud Drive, Google Drive or On My iPhone) and Pennyfield saves a backup there once a day when you leave the app, plus a copy for each of the last 8 weeks. Restore any of them with Restore from file.

Includes every 0.7.0 update below: investments, returns and tax by year, and auto top-up.

## 0.7.0 update - 2026-11-22 (3)

### Added
- **Investment returns:** the Investments page shows what everything is worth today, your real yearly return (XIRR) across all investments, interest earned but not paid yet, and interest still to come. Set your tax slab to see it after tax.
- Each investment shows its return a year against its rate, interest over the term, what is still to come, the total at maturity and the rate after tax.
- **Coming up:** the expected interest and maturity payouts for the next 12 months.
- **Money coming back:** a chart of principal returning each month, with the amount due later.
- **Interest received:** a 12-month chart, plus this tax year against the last.
- **Split:** money by type, issuer or rating, with a note when one issuer or rating holds more than half.
- **TDS likely this year:** warns when one bank is heading past ₹50,000 of interest in the tax year, or one company past ₹10,000, with the Form 15G/15H hint.
- Tax by year has your tax slab, an estimated tax and what is left to pay after TDS.

## 0.7.0 update - 2026-11-22 (2)

### Added
- **Auto top-up:** Settings, Transactions, Auto top-up. Pick your main account (where income arrives) and the accounts it tops up. Whenever money leaves a topped-up account, Pennyfield first adds a transfer from the main account for the same amount, or only what the account is short. The transfer shows in Activity and follows the payment when you edit or delete it.
- On the add sheet, the "From HDFC" chip skips the top-up for one entry.
- Turning an account on offers to add top-ups for this month's earlier payments.

## 0.7.0 update - 2026-11-22

### Added
- **Investments:** Advanced, Investments tracks fixed deposits, bonds, government bonds and treasury bills. Add one with its amount, rate, interest schedule, maturity date and the account the money came from; record each payout (interest with the tax withheld, part of the principal, maturity or a sale).
- Buying moves the money into an Investments account, interest arrives as income after tax, and principal moves back, so balances and net worth stay right. A bond bought below or above face value books the difference as a gain or loss when it closes.
- **Tax by year:** interest, tax withheld and gains for each tax year, with a Share button. For rupees it follows Indian rules (April to March, TDS, short-term, long-term at 12.5% and unlisted bond gains); elsewhere pick the month your tax year starts.
- **Need the money by a date:** flags investments that pay back after it.
- A Home card lists investments maturing in the next 30 days, or past maturity without a payout.
- Reminders three days before an investment matures, and each April a prompt to add last year's interest on cumulative deposits (Indian rules). Turn them off in Settings, Reminders.

## [0.7.0] - 2026-11-11

### Changed
- **The app is now called Pennyfield.** Same app, same data; it updates in place.

Includes every 0.6.0 update below: business and personal, the Business page, groups, select many entries and Archive.

## 0.6.0 update - 2026-11-11 (5)

### Added
- **Select many entries:** long-press an entry and choose Select, tap more, then change their category, set them to count as business or personal, or delete them. Each change can be undone.
- **Archive:** Settings, Transactions, Archive leaves a past year (calendar or April–March) out of totals, so a new year starts clean. Looking at a month or year inside the archive still shows it, and balances don't change.
- The Business page offers to delete an old "business" tag, which no longer does anything.

## 0.6.0 update - 2026-11-11 (4)

### Added
- **Business page:** a 12-month chart of money in and out (tap a month to view it), Month, Year, All or a custom date range, filters for category, account and payee, income by source with change from the previous period, and costs by payee as a share of revenue.

### Changed
- **Simpler business and personal:** the category decides. The add sheet no longer has a Business/Personal chip. An entry's detail screen has a "Counts as" row for the rare exception, and switching a category's Business setting resets its entries to follow it.

## 0.6.0 update - 2026-11-11 (3)

### Fixed
- An expense titled "Income tax" or "Tax" now counts as income tax on the Business and tag pages, whatever its category.

## 0.6.0 update - 2026-11-11 (2)

### Changed
- **Groups are back** as an optional field under Business in Edit category. Insights has both breakdowns again: Groups (like Essentials and Lifestyle) and Business / personal.
- The Home Business card covers the last 3 months, so a payout and the costs it paid for land in the same window instead of making one month look negative. It also shows this month's combined spending, personal and business.
- The Home hero reads "Personal spending" once you have business entries, so it's clear business costs are in the Business card.
- The add sheet shows applied tags on the Tags chip, which now sits next to Account. Tags in the picker are larger.

### Fixed
- Applying a tag no longer pushes the add sheet's fields up into the header.

## 0.6.0 update - 2026-11-11

### Added
- **Business and personal:** turn on Business for a category (Edit category) and its entries count as business. Flip a single entry with the Business/Personal chip in the add sheet. The chip only shows once a category is marked Business.
- **Business on Home:** the hero shows personal spending only, and a Business card shows this month's money in, money out and profit. Tap it for the Business page: profit, margin, ROI, by month, costs by category and every business entry.

### Changed
- Category groups are replaced by the Business switch. Insights' "Groups" breakdown now splits business from personal.
- Existing `business` tags are converted on update: a category where most entries carry the tag becomes Business. The tags themselves are kept.

## 0.6.0 update - 2026-11-10

### Added
- **Accounts remembered per type:** expenses, income and transfers each open on the account you last used for them, and a transfer opens on your last from/to pair.
- **Count cash / Update balance** on an account: type the real amount and the difference is added as one entry.
- **Profit on tags:** a tag with both income and spending shows revenue, costs, profit, margin and ROI for the month, the year or all time, with a monthly list. Spending in a category called Tax or Income tax is kept out of costs and shown as profit after tax.

## 0.6.0 update - 2026-11-09

### Added
- **More default categories:** Fuel, Rent, EMI & Loans, Insurance, Family and Personal care for spending; Interest and Business for income. Existing installs get the ones they don't have yet.
- Short notes on the category and tag pickers explaining what each is for.

### Changed
- "Memo" is now "Note", and the Title field shows an example.

### Fixed
- Category icons in the add sheet were hard to see in the Ink look.
- Search results and recent searches no longer slide over the search bar.

## [0.6.0] - 2026-11-06

### Added
- **Advanced tab** replaces the Budgets tab, with Budgets, What if, Money map, Monthly recap and Ask.
- **What if:** change your spending, income or a one-off purchase and see your forecast balance for the next year.
- **Money map:** categories as tiles sized by spending. Tap one to see its payees.
- **Monthly recap:** last month's summary, ready to share.
- **Ask** (iPhones with Apple Intelligence): questions about your spending, answered on the phone.
- **Daily spending amount** on Home, after upcoming bills.
- **Quick add:** type "uber 250 card yesterday" to open a filled-in transaction.
- **Widgets:** Home and Lock Screen on iPhone, home screen on Android. Add a Control Center button, an Action Button shortcut or use Siri.
- **Price increase alerts** for regular payments.
- **Hourly pay:** see costs in hours of work.

### Changed
- **New default look:** Ink, with Blue, Teal, Plum and Bronze as alternatives. Charts and icons use shades of your theme colour. Multicolour categories are still in Settings.
- **Fewer icon options:** Solid (default) or Line.
- **About** now shows the app icon and version, with Check for updates, Report a bug and Source code.
- **Larger buttons and switches** throughout, with the selected option filled in your theme colour.
- **Settings** is organised into groups with search, in Calm, Glass or List style.
- **Home and Insights** are reordered and grouped into clearer sections.
- Charts animate when you scroll to them.
- Small fixes can now reach your phone without a new install. The app checks when it opens and applies them the next time you open it. Your financial data isn't sent.

### Fixed
- Adding or editing an account, budget, category or recurring rule, and Search, showed two titles, with the form sliding over the Cancel and Save bar.
- Tapping the amount while typing a name opened the keypad on top of the keyboard, leaving no room for the form.
- Switches turned almost white when on, hiding the thumb in dark mode. They now use iOS green.
- Switches sat above the middle of their row.

## [0.5.2] - 2026-11-05

### Changed
- New default look: duotone icons on graphite tiles with a soft colour accent per category, on the Titanium palette. Installs that never changed their icons or category colours switch over; a look you picked is kept.

## [0.5.1] - 2026-11-05

### Added
- Choose what the line under each transaction shows in Settings → Transaction rows: the memo (or the category when there is none, the default), the category, the category and memo, or the category and account.
- Long-press a transaction to add or edit its memo, change its category, move it to another account, or see every payment to the same merchant.
- The transaction screen shows the memo under the title (tap to edit), how this payment compares with earlier ones to the same merchant, and the category budget it draws on. Category and account open their own screens.
- Activity shows spending per day for the month in view, with the daily average; tap a day to jump to it. Each day header has a bar for that day's spending against the month's biggest day.
- Activity quick filters: Expense, Income, With memo and a minimum amount.
- Home shows the last seven days as bars under the month's spending; tap a day to open it in Activity.
- The Add sheet fills in the last amount when you pick a previous title, suggests earlier memos while you type one, shows what you have spent today, and offers "Add another" after saving.

### Changed
- Insights puts the month-end forecast right under the total and groups the rest of the analyzer together. "More insights" is folded into Insights.
- Cash flow is drawn as money in and money out adding up over the period, with the gap between them shaded.
- Category trends show the change in money by default; tap for the percentage.
- Share bars for categories and merchants all measure against the largest row.
- Budgets on Home are slim bars that read like the forecast.
- The calendar tints each day by how much you spent; the separate heatmap on Home is gone.
- Customize Home moved to Home's top bar.
- Settings starts straight with your settings; the app card at the top is gone (the version is under About).
- Tapping Top categories on Home opens Insights on the same month; "All" under Recent opens the current month in Activity.

### Fixed
- Cash flow drew spending in the accent colour instead of the spending colour.

## [0.5.0] - 2026-11-04

### Added
- Spend analyzer in Insights for the current month: a month-end forecast (what you have spent, bills still due and your everyday pace, against your budget), categories running well above or below their usual level by this day of the month, your patterns over the last three months (busiest weekday, time of day, typical payment) and repeat payments that are not set up yet, which you can track as recurring in one tap.
- Home shows what is left across your accounts, under the spending figures, with each account's balance. Tap it for Accounts. It can be moved or hidden in Settings → Home screen.
- Adding an expense shows what is left in its budget after it, or how far it goes over.
- Merchants: Activity can group the month by merchant, with each one's total, number of payments and average. Searching for a merchant shows the same summary above the results. Tap either for every payment to it.

### Changed
- Home leads with spending: what you spent this month is the big number, with your pace against the budget or last month, the spending curve and a strip for today, your daily average and what is left of the budget (or what you earned, without one).
- A new app icon: a silver receipt with a gold total on graphite, with matching dark, tinted and Android themed versions.
- Settings is easier to scan: colour tiles like iOS Settings, a summary of your entries, accounts and categories, clearer groups, and notes on what the month start and your data choices do.
- Activity puts the month's spent, earned and net above the monthly chart, with a key for the bars and lines, and lists each day as its own card.
- Insights keeps Spent, Earned or Both next to the account and tag filters, in one row.
- A friendlier first screen before your first transaction.

### Removed
- The alternate Rupee app icon.

### Fixed
- Tapping a bar or point on a chart no longer deselects it a moment later. The selection stays until you tap it again or tap elsewhere, and resets when you change period.
- Payments to one merchant written different ways are combined everywhere: "TikHub", "TIKHUB API", "tikhub.io" and "Tikhub Pvt Ltd" are one payee in Activity, Search, Insights and the year in review.

## [0.3.1] - 2026-10-27

### Changed
- Titanium is the default look: graphite and warm white in dark mode, a champagne titanium accent, a light-catching edge on every card, and symbols on brushed-metal tiles.
- Home shows what you spent and earned this month under net worth, in place of "Left this month" and "Safe to spend".

### Fixed
- The category summary card had no side padding, so its figures touched the edges.
- Chart end labels and the scrub read-out were clipped at the right edge on iPhone.

## [0.3.0] - 2026-10-27

### Added
- Home opens on what matters: net worth, what is left this month and how much you can spend per day, with a spending pace curve against last month. Budget status, upcoming bills, top categories and recent entries appear only when there is something to show.
- Budgets show their pace: calm while on track, amber when the period is heading over, red once over, with upcoming bills drawn ahead of time.
- Rollover budgets: carry what is left (or overspent) into the next period.
- Hide amounts: mask every amount in the app with one tap, charts keep their shape.
- Insights: net worth over time (total or by account), cash flow with savings rate, a money flow chart from income to categories and savings, period comparison by category, top payees, and category trends with sparklines.
- Monthly report and a year in review, both shareable as an image with or without amounts.
- Spending calendar with bills due and no-spend days, plus your current and best no-spend streak.

### Changed
- New look. Pick it in Settings → Appearance: System (clean white and black, like Apple's own apps; the new default), Titanium (graphite and brushed metal, made for dark mode) or Paper (the original warm look). Ink is the new default accent; Blue and Titanium join the others.
- Mono by default: categories, icons and charts in shades of grey, told apart by symbol and lightness, with an ink accent. Colour is reserved for money that means something: income, spending and budgets that are over. Prefer colour? Settings → Appearance → Categories → Colour.
- Icons are SF Symbols by default, in ink on neutral tiles. Soft tints, colour tiles (like iOS Settings) and symbols only are in Settings → Appearance → Icon tiles.
- Amounts use SF Pro Rounded, as in Wallet and Fitness.
- Settings opens with a summary card and groups rows into Money, Preferences, Appearance, Privacy and alerts, and Data.
- The Insights tab icon is a bar chart.
- Category rows show their group and how many transactions they hold.

### Fixed
- Editing a category from Insights opened it over an empty Settings screen.
- The category editor's body could slide under its toolbar on iOS.
- Reordering categories snapped rows back and scrolled the list while dragging.
- Finishing a swipe on a category opened it; tapping another row now closes an open swipe first.
- Deleting a category nothing uses asked where to move its transactions; it now deletes at once with Undo.
- Picking a colour in the category editor lagged.

## [0.2.0] - 2026-10-15

### Added
- Pocket money: mark an account you top up from another (for example Cash from Salary) with a refill amount. Home shows what is left, leftover included, with a Refill button that opens the transfer already filled in. After a refill, the next entry opens as an expense on that account.
- Accent colours in Settings → Appearance: Gold, Silver, Slate, Sage and Copper. Silver is the new default.
- New app icon, and a Rupee alternate icon you can pick in Settings → Appearance → App icon.

### Fixed
- Edit sheets for accounts, budgets, recurring rules and categories opened blank on iOS 26.
- The keyboard covered the memo field and the bottom of the add sheet while typing.
