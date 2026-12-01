// 关卡数据。M1 只有第一关（熔炉），后面几关的骨架先留好。
//
// 每关：主题、背景、波次表。改关卡不用碰引擎代码。

export const LEVELS = [
  {
    id: "forge",
    name: "熔炉",
    bg: "ground",
    groundY: 150,
    waves: [
      { at: 1.0, kinds: ["grunt", "grunt"], from: "both" },
      { at: 5.0, kinds: ["grunt", "grunt", "archer"], from: "both" },
      { at: 11.0, kinds: ["archer", "charger"], from: "both" },
      { at: 17.0, kinds: ["grunt", "charger", "grunt", "archer"], from: "both" },
    ],
  },
];

export const levelById = (id) => LEVELS.find((l) => l.id === id) ?? LEVELS[0];
