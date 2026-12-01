// 关卡数据。改关卡不用碰引擎代码。
//
// 每关：主题、背景、波次表、Boss。
// 波次规则（见 waves.js）：每波最多 2 个，**场上清空才刷下一波**，
// 所以 waves 的先后顺序就是难度曲线，不用写时间。
//
// 难度设计（M3 调过一轮，依据是 tools/difficulty.mjs 的实测）：
//   熔炉 6 波 —— 教学关。只出现锈兵和寒弩，冲卒第 5 波才首次登场。
//   冰窟 7 波 —— 远程多，逼玩家学会走位和冲刺。
//   雷塔 8 波 —— 全兵种混合，冲卒成对出现。
// 原来是三关各 8 波、第 4 波就上冲卒，实测一个"不会躲"的玩家在第 8 波必死，
// 第一关不该这么劝退。

export const LEVELS = [
  {
    id: "forge",
    name: "熔炉",
    bg: "ground",
    groundY: 150,
    waves: [
      { kinds: ["grunt"], from: "right" },
      { kinds: ["grunt"], from: "left" },
      { kinds: ["grunt", "grunt"], from: "both" },
      { kinds: ["archer"], from: "right" },
      { kinds: ["grunt", "archer"], from: "both" },
      { kinds: ["charger"], from: "right" },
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
      { kinds: ["grunt", "grunt"], from: "both" },
      { kinds: ["charger", "grunt"], from: "both" },
      { kinds: ["archer", "archer"], from: "both" },
      { kinds: ["charger"], from: "left" },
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
    // 实测：8 波、两波"双冲卒"，三种打法全部卡死在第 7 波。
    // 砍到 7 波、去掉双冲卒，保留"冲卒+远程"的组合压力。
    waves: [
      { kinds: ["grunt", "archer"], from: "both" },
      { kinds: ["charger"], from: "right" },
      { kinds: ["archer", "archer"], from: "both" },
      { kinds: ["charger", "grunt"], from: "both" },
      { kinds: ["grunt", "grunt"], from: "both" },
      { kinds: ["charger", "archer"], from: "both" },
      { kinds: ["grunt", "charger"], from: "both" },
    ],
    boss: "warden",
  },
];

export const levelById = (id) => LEVELS.find((l) => l.id === id) ?? LEVELS[0];
export const levelIndex = (id) => Math.max(0, LEVELS.findIndex((l) => l.id === id));
