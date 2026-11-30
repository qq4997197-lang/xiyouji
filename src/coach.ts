import { pipeKey } from "./geo";
import { pathToAnyTank } from "./pipes";
import { crudeStored, fullestTankRatio, monthIndex } from "./queries";
import type { LeakKind, MatchState } from "./types";

/** One line of advice for the human. Kept short enough for the bottom bar. */
export function coachText(state: MatchState): string {
  if (monthIndex(state.time) >= 5) {
    return "收官月。罐里、车上、手里没卖掉的油、矿、气，结算时都是 0。";
  }
  const leak = yourLeak(state);
  if (leak === "burst") return "有管子破了。点「抢修」，花 40 元补上。";
  if (leak === "uturn") return "有一格折返了。点「拆管」把那格拆掉重铺。";
  if (leak === "span") return "有一截直线太长。在中间向上分出一格，把跨度断开。";
  if (leak === "detour") return "管子绕远了。拆掉弯路，改铺近路。";

  const flags = state.flags.you.some(Boolean);
  const exploring = state.explorers.some((job) => job.owner === "you");
  const revealed = state.revealed.you.some((row) => row.some(Boolean));
  const wells = state.wells.filter((well) => well.owner === "you");
  const tanks = state.tanks.filter((tank) => tank.owner === "you");
  const carts = state.carts.filter((cart) => cart.owner === "you");
  const connected = wells.some((well) => wellConnected(state, well.col));

  if (!revealed && !exploring) return "点「勘探」，再点你的地面。点「查看」可以拖着看整张地图。";
  if (exploring && !flags) return "勘探员还在地下。出了红旗，才能放磕头机。";
  if (!flags) return "这回没看到油。换一格再探，或者用「探测」看清 3×3。";
  if (wells.length === 0) return "红旗处点「磕头机」。井要落在有旗的那一格地面上。";
  if (tanks.length === 0) return "放一座储油罐。没有罐子，抽上来的油会溢出去罚款。";
  if (!connected) return "点「管道」，从井正下方的土层拖到罐正下方。旧管子上再拖，就是分叉。";
  if (carts.length === 0) return "买一辆牛车。两厂都开着时，它会赶去更贵的那边。";

  const best = Math.max(state.prices.left, state.prices.right);
  const stored = crudeStored(state, "you");
  const open = state.players.you.sellLeft || state.players.you.sellRight;
  if (stored >= 80 && best >= 1.12 && !open) return "有一边已经比较贵。打开那边的收购，让牛车出发。";
  if (open && best < 0.85 && stored < 480 && fullestTankRatio(state, "you") < 0.7) {
    return "现在价钱偏低。关掉两厂，油会先存在罐里。";
  }
  if (fullestTankRatio(state, "you") >= 0.8) return "油罐快满了。再买一个罐，或先卖一程，免得溢流。";
  return "直线别超过 6 格，也别 180° 折返。铺进别人的地要罚款。";
}

function wellConnected(state: MatchState, col: number): boolean {
  const tanks = state.tanks.filter((tank) => tank.owner === "you").map((tank) => tank.col);
  return pathToAnyTank(state.pipes, "you", col, tanks) !== null;
}

function yourLeak(state: MatchState): LeakKind | null {
  const order: LeakKind[] = ["burst", "uturn", "span", "detour"];
  let found: LeakKind | null = null;
  for (const pipe of state.pipes) {
    if (pipe.owner !== "you") continue;
    const kind = state.leak[pipeKey(pipe.r, pipe.c)];
    if (!kind) continue;
    if (!found || order.indexOf(kind) < order.indexOf(found)) found = kind;
  }
  return found;
}

export const MONTH_LABELS = ["一月", "二月", "三月", "四月", "五月", "六月"];

export const TIER_LABEL = { poor: "贫", mid: "中", rich: "富" } as const;

export const HELP_PAGES: { title: string; body: string }[] = [
  {
    title: "这一局比什么",
    body: "四个人比利润：结算现金减去开局的 2500 元。\n\n一局 8 分钟，日历写成 6 个月，每月 80 秒。可以 1×、2×、3×。\n\n第 6 月结束时，没卖掉的原油、矿石、天然气全部作废。\n\n这一局不能升级管子、牛车和油罐。想多运，就再买一套。",
  },
  {
    title: "勘探和磕头机",
    body: "「勘探」60 元。点自己的地面，8 秒后回报。石油有两成可能漏报。看到油就插红旗。\n\n「探测」120 元。点一个地下格，看清周围 3×3。\n\n「磕头机」180 元，只能放在红旗上。约 3 秒建成，每秒约 3 桶。同一片油田可以多口井一起抽。",
  },
  {
    title: "管子和罚款",
    body: "「管道」按住拖，每格 10 元。从旧管子上再拖，就是分叉。井和罐正上方那一格要接上。\n\n直线超过 6 格、180° 折返、绕路超过直线的 1.8 倍，都会漏。漏的那段只过一半的油，每 8 秒还罚款。\n\n铺进别人的地，当场罚 40 元。罐子满了还在抽，每溢 50 桶罚 20 元。\n\n管子自己响的时候，3 秒内点「抢修」（40 元）可以免掉破损。",
  },
  {
    title: "什么时候卖",
    body: "油罐 140 元，装 600 桶，最多 3 座。牛车 100 元，一趟 80 桶，来回约 8 秒。\n\n左右两厂价钱在 0.20 到 1.50 元之间走，常常一边贵一边贱。两厂都开，牛车去更贵的那边。都关上，就只囤不卖。\n\n矿石卖给牛百万，天然气在气井上卖，都不占牛车。\n\n第一套产线大约 560 元。分地后手里还有 1500 元。",
  },
];
