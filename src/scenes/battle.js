// 战斗场景（M1）：关卡 + 波次 + 杂兵 + 连击 + 结算。

import { createPlayer } from "../game/player.js";
import { createEnemy } from "../game/enemy.js";
import { createWaveRunner } from "../game/waves.js";
import { levelById } from "../game/levels.js";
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
const GOLD = hex("#ffc85a");
const PINK = hex("#f53cd1");

const COMBO_LABEL = ["SLASH", "DOUBLE", "CLEAVE"];
const COMBO_KEEP = 2.2; // 这么久没打中就断连击

const MODS = { slash: R.slash, double: R.double, cleave: R.cleave };

export function createBattle(screen, time, levelId = "forge") {
  const level = levelById(levelId);
  const G = level.groundY ?? screen.groundY;
  const W = screen.w;

  const player = createPlayer(MODS, 90, G);
  const runner = createWaveRunner(level.waves, MODS, G, W);
  const enemies = [];
  const floaters = [];

  let combo = 0;
  let comboT = 0;
  let score = 0;
  let phase = "fight"; // fight | win | lose
  let phaseT = 0;
  let banner = "";
  let bannerT = 0;

  function popBanner(s, dur = 1.6) {
    banner = s;
    bannerT = dur;
  }

  return {
    player,
    enemies,
    level,
    get combo() {
      return combo;
    },
    get score() {
      return score;
    },
    get phase() {
      return phase;
    },

    reset() {
      enemies.length = 0;
      floaters.length = 0;
      runner.reset();
      const p = player.p;
      p.hp = p.maxHp;
      p.x = 90;
      p.y = G;
      p.vx = 0;
      p.vy = 0;
      p.state = "idle";
      p.attack = null;
      p.comboIndex = 0;
      p.queued = false;
      p.hurtT = 0;
      p.iframe = 0;
      combo = 0;
      comboT = 0;
      score = 0;
      phase = "fight";
      phaseT = 0;
      banner = "";
      bannerT = 0;
    },

    update(dt) {
      const p = player.p;
      phaseT += dt;
      if (bannerT > 0) bannerT -= dt;

      if (phase !== "fight") {
        // 结算后仍然让特效和角色慢慢停下
        player.update(dt, { held: () => false, pressed: () => false, take: () => false, peek: () => false, axis: 0, step() {}, endFrame() {} }, G, W);
        for (const e of enemies) e.update(dt, p, G);
        updateFloaters(floaters, dt);
        if (phase === "win" && phaseT > 2.2) this.reset();
        if (phase === "lose" && phaseT > 2.2) this.reset();
        return;
      }

      player.update(dt, this.input, G, W);

      // 波次
      for (const e of runner.update(dt, enemies.filter((x) => !x.e.dead).length)) {
        enemies.push(e);
      }

      // 敌人
      for (const e of enemies) e.update(dt, p, G);
      // 挤在一起就互相推开，避免叠成一个色块；跑两遍才推得开（一遍只解一半重叠）
      for (let k = 0; k < 2; k++) for (const e of enemies) e.separate(enemies, p.x);

      // 连击计时
      if (comboT > 0) {
        comboT -= dt;
        if (comboT <= 0) combo = 0;
      }

      // ---- 玩家攻击 → 敌人
      const a = p.attack;
      const active = activeHit(a);
      if (active) {
        const hb = player.hitbox();
        if (hb) {
          for (const e of enemies) {
            if (e.e.dead) continue;
            if (!overlap(hb, e.box)) continue;
            const done = applyHit({
              attack: a,
              hit: active.hit,
              index: active.index,
              attacker: player,
              target: e,
              damage: hb.damage,
              time,
              floaters,
              sparkMod: R.hitSpark,
              numberMod: R.damageNumber,
            });
            if (done) {
              combo += 1;
              comboT = COMBO_KEEP;
              score += 10 + combo * 2;
              if (e.e.dead) {
                score += e.e.K.score;
                popBanner(`+${e.e.K.score}`, 0.7);
              }
            }
          }
        }
      }

      // ---- 敌人攻击 → 玩家
      for (const e of enemies) {
        if (e.e.dead) continue;
        const eh = e.hitbox();
        if (!eh) continue;
        if (!overlap(eh, player.box())) continue;
        if (e.e.attack?._playerHit) continue;
        if (e.e.attack) e.e.attack._playerHit = true;
        const dmg = player.hurt(eh.damage, e.e.x, { push: 80, stun: 0.26, iframe: 0.6 });
        if (dmg > 0) {
          combo = 0;
          comboT = 0;
          time.hitstop(0.10, 0.14, 2);
        }
      }

      updateFloaters(floaters, dt);

      // ---- 胜负
      if (p.hp <= 0) {
        phase = "lose";
        phaseT = 0;
        popBanner("DEFEAT", 2.2);
      } else if (runner.done && enemies.every((e) => e.e.dead)) {
        phase = "win";
        phaseT = 0;
        popBanner("STAGE CLEAR", 2.2);
      }
    },

    draw(frame) {
      const p = player.p;

      player.drawFx(frame, "back");
      for (const e of enemies) e.drawFx(frame, "back");

      // 敌人（先画死的，再画活的）
      for (const e of enemies) if (e.e.dead) e.draw(frame);
      for (const e of enemies) if (!e.e.dead) e.draw(frame);

      player.draw(frame, time.clock);

      player.drawFx(frame, "front");
      for (const e of enemies) e.drawFx(frame, "front");
      drawFloaters(floaters, frame);

      // 敌人小血条（只给受伤的显示，避免满屏都是条）
      const P = painterFor(frame).place(0, 0, false, 0);
      P.lightK = 1;
      P.layer = "front";
      for (const e of enemies) {
        if (e.e.dead || e.e.hp >= e.e.maxHp) continue;
        const bx = Math.round(e.e.x) - 8, by = Math.round(e.e.y) - 44;
        P.rect(bx - 1, by - 1, 18, 4, HP_BACK);
        P.rect(bx, by, 16, 2, HP_EDGE);
        P.rect(bx, by, Math.max(1, Math.round((16 * e.e.hp) / e.e.maxHp)), 2, HP_E);
      }

      // ---- HUD
      const hpw = 64;
      P.rect(6, 6, hpw + 2, 6, HP_BACK);
      P.rect(7, 7, hpw, 4, HP_EDGE);
      P.rect(7, 7, Math.round((hpw * p.hp) / p.maxHp), 4, HP_P);
      P.text("HP", 6 + hpw + 6, 6, TEXT, { font: "mini" });

      // 波次进度
      const waveTxt = `WAVE ${Math.min(runner.spawnedCount, runner.total)}/${runner.total}`;
      P.text(waveTxt, 6, 16, DIM, { font: "mini" });

      // 分数
      P.text(`${score}`, frame.w - 6, 6, GOLD, { font: "mini", align: "right" });

      // 连击
      if (combo > 1) {
        const k = Math.min(1, comboT / COMBO_KEEP);
        P.text(`${combo} HITS`, frame.w / 2 - 30, 8, PINK, { font: "mini", align: "center" });
        P.rect(frame.w / 2 - 30, 15, Math.round(60 * k), 1, PINK);
      }

      // 招式名
      if (player.attacking) {
        const label = COMBO_LABEL[p.comboIndex] ?? "";
        P.text(label, frame.w - 6, 16, TEXT, { font: "mini", align: "right" });
      }

      // 横幅
      if (bannerT > 0) {
        const a = bannerT > 0.4 ? 1 : bannerT / 0.4;
        P.text(banner, frame.w / 2, frame.h / 2 - 24, a > 0.5 ? GOLD : DIM, { font: "big", align: "center", outline: 0xff000000 });
      }

      // 底部操作提示
      P.text("J ATTACK  L DASH  I BLOCK  K JUMP", frame.w / 2, frame.h - 9, DIM, { font: "mini", align: "center" });
    },

    debugLines() {
      const p = player.p;
      return [
        `state ${p.state} x ${p.x.toFixed(0)} hp ${p.hp}`,
        `enemies ${enemies.filter((e) => !e.e.dead).length}/${enemies.length} wave ${runner.spawnedCount}/${runner.total}`,
        `combo ${combo} score ${score} phase ${phase}`,
        `stop ${time.frozen ? "FROZEN" : "-"}`,
      ];
    },
  };
}

