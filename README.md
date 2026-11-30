# 吸油记

A portrait mobile prototype of a one-match oilfield tycoon. Four operators share a side-view lease. You explore, flag oil, set a pumpjack, drag pipelines, store crude, and send ox carts to whichever refinery is paying more. When the sixth month ends, unsold crude, ore, and gas are worth nothing.

The player-facing interface is Simplified Chinese. This file is the tuning note.

## Run

```bash
npm install
npm run dev
```

Open the printed local URL. The dev server listens on port **43123**.

```bash
npm run build
npm run preview
```

`npm run sim` plays eight scripted matches (a careful operator and a sloppy one) and checks the economy.

## How to play

1. Start the newbie match. The auction is skipped. You are given two middle-grade plots for 500 each and keep 1500.
2. Drag the field with **查看**. Tap a name in the top bar to jump to that person's land.
3. **勘探** on your ground. A red flag means oil. Only a flagged cell can take a **磕头机**.
4. Place a **油罐**, then **管道**: press and drag across the three pipe rows under the grass. Drag off an existing pipe to branch. The cell directly under a well and the cell directly under a tank must be on the same network.
5. Buy a **牛车**. With both refineries buying, the cart goes to the higher price. Close both to stockpile.
6. **1× / 2× / 3×** speeds the clock, the wells, the carts, and the prices together.
7. Month 6 is the clearance window. Leftover stock is wiped at the whistle.

Ore goes to 牛百万 with **卖矿**. Gas sells from the well with **卖气**. Neither uses the oil carts.

## Economy constants

All of these live in `src/config.ts`. Figures marked 对齐 are the price band and the cast names carried in from the design sheet. Everything else is a 补全 fill-in so one match can be played. None of it is an official table from the original game.

| Item | Value | Note |
| --- | --- | --- |
| Match | 480 s, shown as 6 × 80 s months | 8 real minutes |
| Starting cash | 2500 | same for all four |
| Newbie land | 2 mid plots × 500 = 1000 | auction skipped |
| Guide prices | poor 350 / mid 500 / rich 800 | AI pays these |
| First line | 60 + 180 + 8×10 + 140 + 100 = **560** | explorer, pumpjack, pipe, tank, cart |
| Explorer | 60, 8 s, depth 4, 80% oil accuracy, max 3 | |
| Detector | 120, reveals 3×3 | |
| Pumpjack | 180, builds in 3 s, 3 barrels/s | drains the whole flagged reservoir |
| Pipe | 10 per cell | |
| Tank | 140, 600 barrels, max 3 | |
| Ox cart | 100, 80 barrels, 8 s round trip, max 4 | |
| Ore rig / gas well | 80 at 0.8/s, 160 at 1.0/s with a 200 tank | |
| Oil price | 0.20–1.50, steps every 8 s, move at most 0.15 | band is 对齐 |
| Ore / gas price | 8–12 per piece, 0.40–0.90 per cubic | |
| Unreasonable pipe | straight run over 6 cells, 180° turn, route longer than 1.8× Manhattan | delivery through a leak is 50% |
| Leak fine | every 8 s: 30 + 0.20 × barrels lost | |
| Unowned land | that drag is rejected and fined 40 | |
| Overflow | 20 per 50 barrels spilled | |
| Burst | after 90 s, every 70 s, 40% chance, 3 s warning, 60 fine | repair costs 40 |
| Early finish | 400, only if discovered oil is dry and stocks are empty | |
| Speeds | 1× 2× 3× | |

Profit is cash at the whistle minus 2500. Rank ties break on barrels of crude actually sold. Expired stock does not count as a sale.

## Opponents

- **铁柱** drills several wells, sells through the middle of the range, and his first pipe is messy until he patches it.
- **淑芬** builds a short clean network, waits for a stronger price, and clears the tanks in month 6.
- **富贵** drills less, likes ore and gas, and holds for a very high quote. He can run out of clock.

They pay the same prices you do. A scripted careful player finishes first or second across the seeds in `npm run sim`. A player who lays a long leaking line and sells into the lows finishes last.

## Not in this slice

No auction, no in-match upgrades for pipes, carts, or tanks, no tech tree (the cover button is disabled), no era medals beyond the settlement ranking, no ads, no networking.
