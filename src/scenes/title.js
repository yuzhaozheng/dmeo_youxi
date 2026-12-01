// 标题 / 选关场景。
//
// 存档里 unlocked 记着解锁到第几关，这里把它画成可选列表。
// 场景接口和 battle 一样：update(dt) / draw(frame) / debugLines()，
// 由 main.js 在两者之间切换。

import { painterFor } from "../../vendor/pixelfx/src/core/index.js";
import { hex } from "../../vendor/pixelfx/src/core/color.js";
import { LEVELS } from "../game/levels.js";

const TEXT = hex("#e8e4f4");
const DIM = hex("#6d6880");
const GOLD = hex("#ffc85a");
const PINK = hex("#f53cd1");

export function createTitle(screen, opts = {}) {
  const audio = opts.audio ?? null;
  const save = opts.save ?? null;
  let sel = 0;
  let t = 0;
  let chosen = null;
  let chosenAt = 0;
  let onStart = () => {};

  const unlocked = () => (save ? save.data.unlocked : 1);

  return {
    get choosing() {
      return !!chosen;
    },
    get selected() {
      return sel;
    },
    set onStart(f) {
      onStart = f;
    },

    update(dt) {
      t += dt;
      // 收到"选定了"之后，交给 main 的转场处理，这里只管把动画时间往前推
      if (chosen !== null && t - chosenAt > 0.12) {
        const id = LEVELS[chosen]?.id;
        chosen = null;
        if (id) onStart(id);
      }
    },

    /** 由 main 每帧喂输入（选关只在这里处理，避免和战斗输入打架）。 */
    handleInput(input) {
      if (chosen !== null) return;
      const max = unlocked();
      if (input.pressed("left")) {
        sel = (sel - 1 + max) % max;
        audio?.swap();
      }
      if (input.pressed("right")) {
        sel = (sel + 1) % max;
        audio?.swap();
      }
      if (input.pressed("light") || input.pressed("jump")) {
        chosen = sel;
        chosenAt = t;
        audio?.pickup();
      }
    },

    draw(frame) {
      const P = painterFor(frame).place(0, 0, false, 0);
      P.lightK = 1;
      P.layer = "front";
      const W = frame.w, H = frame.h;

      // 标题
      P.text("PIXEL BRAWLER", W / 2, 30, GOLD, { font: "big", align: "center", outline: 0xff000000 });
      P.text("A SIDE-SCROLLING FIGHT THROUGH 3 STAGES", W / 2, 46, DIM, { font: "mini", align: "center" });

      // 关卡列表
      const max = unlocked();
      const bw = 54, gap = 8;
      const totalW = max * bw + (max - 1) * gap;
      const x0 = (W - totalW) / 2;
      LEVELS.forEach((lv, i) => {
        const x = x0 + i * (bw + gap);
        const y = 72;
        if (i >= max) {
          // 未解锁：画个锁住的框
          P.rect(x, y, bw, 34, 0xff1d1a2a);
          P.rect(x, y, bw, 1, 0xff2b2639);
          P.rect(x, y + 33, bw, 1, 0xff2b2639);
          P.text("LOCKED", x + bw / 2, y + 14, DIM, { font: "mini", align: "center" });
          return;
        }
        const on = i === sel;
        P.rect(x, y, bw, 34, on ? 0xff2b2639 : 0xff1d1a2a);
        P.rect(x, y, bw, 1, on ? GOLD : 0xff3a3550);
        P.rect(x, y + 33, bw, 1, on ? GOLD : 0xff3a3550);
        P.text(lv.id.toUpperCase(), x + bw / 2, y + 8, on ? GOLD : TEXT, { font: "mini", align: "center" });
        P.text(`W${lv.waves.length}`, x + bw / 2, y + 18, DIM, { font: "mini", align: "center" });
      });

      // 当前选中的关卡说明
      const lv = LEVELS[sel];
      if (lv) {
        P.text(`STAGE ${sel + 1} : ${lv.id.toUpperCase()}`, W / 2, 116, TEXT, { font: "mini", align: "center" });
        P.text(blurb(lv.id), W / 2, 125, DIM, { font: "mini", align: "center" });
      }

      // 记录
      if (save) {
        const d = save.data;
        P.text(`BEST ${d.best}   COMBO ${d.bestCombo}   CLEARS ${d.clears}`, W / 2, 140, PINK, { font: "mini", align: "center" });
      }

      // 操作
      P.text("A / D  SELECT      J  START", W / 2, 156, DIM, { font: "mini", align: "center" });
    },

    debugLines() {
      return [`title sel ${sel} unlocked ${unlocked()}`, `chosen ${chosen ?? "-"}`];
    },
  };
}

function blurb(id) {
  switch (id) {
    case "forge":
      return "START SLOW : GRUNTS THEN ARCHERS";
    case "frost":
      return "MORE ARCHERS : KEEP MOVING";
    case "spire":
      return "EVERYTHING AT ONCE : STAY SHARP";
    default:
      return "";
  }
}


