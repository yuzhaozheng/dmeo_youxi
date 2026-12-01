// 战斗场景（M0）：背景 + 主角 + 一个假人 + HUD + 打击特效。
// M1 会在这里接波次、多敌人、结算。

import { createPlayer } from "../game/player.js";
import { createDummy } from "../game/dummy.js";
import { applyHit, activeHit, overlap, updateFloaters, drawFloaters } from "../game/combat.js";
import { painterFor } from "../../vendor/pixelfx/src/core/index.js";
import { hex } from "../../vendor/pixelfx/src/core/color.js";
import * as R from "../fx/registry.js";

const HP_BACK = hex("#1d1a2a");
const HP_EDGE = hex("#3a3550");
const HP_P = hex("#6ee7a0");
const HP_E = hex("#ff5a4a");
const TEXT = hex("#e8e4f4");
const DIM = hex("#6d6880");

const COMBO_LABEL = ["SLASH", "DOUBLE", "CLEAVE"];

export function createBattle(screen, time) {
  const G = screen.groundY;
  const player = createPlayer({ slash: R.slash, double: R.double, cleave: R.cleave }, 100, G);
  const dummy = createDummy(210, G);
  const floaters = [];

  return {
    player,
    dummy,

    update(dt) {
      player.update(dt, this.input, G);
      dummy.update(dt);

      // 攻击判定
      const a = player.p.attack;
      const active = activeHit(a);
      if (active && !dummy.dead) {
        const hb = player.hitbox();
        if (hb && overlap(hb, dummy.box())) {
          applyHit({
            attack: a,
            hit: active.hit,
            index: active.index,
            attacker: player,
            target: dummy,
            damage: hb.damage,
            time,
            floaters,
            sparkMod: R.hitSpark,
            numberMod: R.damageNumber,
          });
        }
      }

      updateFloaters(floaters, dt);
    },

    draw(frame) {
      const W = frame.w;
      player.drawFx(frame, "back");
      if (!dummy.dead) dummy.draw(frame);
      player.draw(frame, time.clock);
      player.drawFx(frame, "front");
      drawFloaters(floaters, frame);

      const p = painterFor(frame).place(0, 0, false, 0);
      p.lightK = 1;
      p.layer = "front";

      // 玩家血条
      const hpw = 64;
      p.rect(6, 6, hpw + 2, 6, HP_BACK);
      p.rect(7, 7, hpw, 4, HP_EDGE);
      p.rect(7, 7, Math.round((hpw * player.p.hp) / player.p.maxHp), 4, HP_P);
      p.text("HP", 6 + hpw + 6, 6, TEXT, { font: "mini" });

      // 假人血条
      if (!dummy.dead) {
        p.rect(6, 15, hpw + 2, 5, HP_BACK);
        p.rect(7, 16, hpw, 3, HP_EDGE);
        p.rect(7, 16, Math.round((hpw * dummy.hp) / dummy.maxHp), 3, HP_E);
        p.text("DUMMY", 6 + hpw + 6, 15, TEXT, { font: "mini" });
      } else {
        p.text("DUMMY DOWN", 6, 15, HP_E, { font: "mini" });
      }

      // 连段提示（右上角，别挡血条）
      if (player.attacking) {
        const label = COMBO_LABEL[player.p.comboIndex] ?? "";
        p.text(label, W - 6, 6, TEXT, { font: "mini", align: "right" });
      }

      // 底部提示
      p.text("J ATTACK   L DASH   I BLOCK   K JUMP", W / 2, frame.h - 9, DIM, { font: "mini", align: "center" });
    },

    debugLines() {
      const s = player.p.state;
      return [
        `state ${s} face ${player.p.face > 0 ? ">" : "<"}`,
        `x ${player.p.x.toFixed(0)} y ${(G - player.p.y).toFixed(0)} vx ${player.p.vx.toFixed(0)}`,
        `atk ${player.p.attack ? player.p.attack.t.toFixed(2) : "-"} combo ${player.p.comboIndex}`,
        `dummy ${dummy.hp} stop ${time.frozen ? "FROZEN" : "-"}`,
      ];
    },
  };
}
