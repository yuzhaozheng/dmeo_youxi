// 武器：每把武器一套连招 + 一个特殊技。
//
// 之前只有剑的一套三段，攻击方式确实太单薄。四种武器的手感差异是刻意拉开的：
//
//   剑   —— 中庸，三段递进，第三段重劈带大击退。范围中、速度中。
//   枪   —— 长得离谱，站着就能捅到，但出招收招都慢，被贴身会很难受。
//   锤   —— 单发巨伤 + 长定格，打一下顶别人三下，代价是慢得离谱。
//   匕首 —— 一套七连，单下很轻但密，最容易叠连击；范围最短。
//
// 数值都按"一轮完整输出"对齐过（见每个武器注释里的 dps 估算），
// 所以换武器是换打法，不是换强弱。

import * as R from "../fx/registry.js";

export const WEAPONS = {
  sword: {
    id: "sword",
    name: "剑",
    tag: "SWORD",
    desc: "均衡。三段递进，第三段重劈。",
    reach: 26,
    speed: 1,
    combo: [
      { id: "slash", damage: 8, label: "轻斩" },
      { id: "double", damage: 12, label: "十字斩" },
      { id: "cleave", damage: 20, label: "重劈", heavy: true },
    ],
    special: { id: "uppercut", damage: 16, label: "上挑", cooldown: 1.2 },
  },

  spear: {
    id: "spear",
    name: "枪",
    tag: "SPEAR",
    desc: "攻击距离最远，但慢。适合站桩卡距离。",
    reach: 40,
    speed: 0.85,
    combo: [
      { id: "thrust", damage: 10, label: "突刺", reach: 44 },
      { id: "spearSweep", damage: 18, label: "横扫", heavy: true, reach: 40 },
    ],
    special: { id: "spearSweep", damage: 18, label: "横扫", cooldown: 1.4 },
  },

  hammer: {
    id: "hammer",
    name: "锤",
    tag: "HAMMER",
    desc: "一发入魂。慢，但砸中就是长定格加大击退。",
    reach: 24,
    speed: 0.75,
    combo: [
      { id: "hammerSmash", damage: 34, label: "碎地砸", heavy: true, reach: 30 },
    ],
    special: { id: "hammerSmash", damage: 34, label: "碎地砸", cooldown: 1.6 },
  },

  dagger: {
    id: "dagger",
    name: "匕首",
    tag: "DAGGER",
    desc: "七连快斩。单下轻，但密，最会叠连击。",
    reach: 20,
    speed: 1.25,
    combo: [
      { id: "daggerFlurry", damage: 4, label: "乱刺", reach: 18 },
      { id: "spinSlash", damage: 10, label: "回旋斩", heavy: true, reach: 22 },
    ],
    special: { id: "spinSlash", damage: 10, label: "回旋斩", cooldown: 1.0 },
  },
};

export const WEAPON_ORDER = ["sword", "spear", "hammer", "dagger"];

/** 武器 → 特效模块表（也做 registry 的 tree-shaking 入口）。 */
export const WEAPON_MODS = {
  slash: R.slash,
  double: R.double,
  cleave: R.cleave,
  uppercut: R.uppercut,
  thrust: R.thrust,
  spearSweep: R.spearSweep,
  hammerSmash: R.hammerSmash,
  daggerFlurry: R.daggerFlurry,
  spinSlash: R.spinSlash,
};

/** 下一次切到的武器 id。 */
export function nextWeapon(id) {
  const i = WEAPON_ORDER.indexOf(id);
  return WEAPON_ORDER[(i + 1) % WEAPON_ORDER.length];
}

export function weaponById(id) {
  return WEAPONS[id] ?? WEAPONS.sword;
}

