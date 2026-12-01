// 关卡数据。改关卡不用碰引擎代码。
//
// 每关：主题、背景、波次表、Boss。
// 波次规则（见 waves.js）：每波最多 2 个，**场上清空才刷下一波**。
// 所以 waves 的先后顺序就是难度曲线，不用再写时间。

export const LEVELS = [
  {
    id: "forge",
    name: "熔炉",
    subtitles: ["锈兵", "寒弩", "冲卒"],
    bg: "ground",
    groundY: 150,
    waves: [
      { kinds: ["grunt"], from: "right" },
      { kinds: ["grunt"], from: "left" },
      { kinds: ["grunt", "grunt"], from: "both" },
      { kinds: ["archer"], from: "right" },
      { kinds: ["grunt", "archer"], from: "both" },
      { kinds: ["charger"], from: "right" },
      { kinds: ["grunt", "charger"], from: "both" },
      { kinds: ["charger", "archer"], from: "both" },
    ],
    boss: "warden",
  },
  {
    id: "frost",
    name: "冰窟",
    bg: "sky",
    groundY: 150,
    waves: [
      { kinds: ["archer"], from: "left" },
      { kinds: ["archer", "archer"], from: "both" },
      { kinds: ["charger", "grunt"], from: "both" },
      { kinds: ["archer", "grunt"], from: "both" },
      { kinds: ["charger"], from: "left" },
      { kinds: ["charger", "charger"], from: "both" },
      { kinds: ["archer", "grunt"], from: "both" },
      { kinds: ["charger", "archer"], from: "both" },
    ],
    boss: "warden",
  },
  {
    id: "spire",
    name: "雷塔",
    bg: "dark",
    groundY: 150,
    waves: [
      { kinds: ["grunt", "archer"], from: "both" },
      { kinds: ["charger", "charger"], from: "both" },
      { kinds: ["archer", "archer"], from: "both" },
      { kinds: ["charger", "grunt"], from: "both" },
      { kinds: ["charger", "archer"], from: "both" },
      { kinds: ["grunt", "charger"], from: "both" },
      { kinds: ["charger", "charger"], from: "both" },
      { kinds: ["archer", "charger"], from: "both" },
    ],
    boss: "warden",
  },
];

export const levelById = (id) => LEVELS.find((l) => l.id === id) ?? LEVELS[0];
export const levelIndex = (id) => Math.max(0, LEVELS.findIndex((l) => l.id === id));
