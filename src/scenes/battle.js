// 战斗场景：关卡推进 + 波次 + 杂兵 + Boss + 连击 + 结算。
//
// 三个防卡死的硬规矩（之前就是在这里卡住的）：
//   1. 死掉的敌人要真的从数组里删掉，不能只标记 dead —— 否则数组只增不减，
//      每帧的 update/separate/draw 都跟着涨，玩几分钟就卡成幻灯片。
//   2. 波次只在"场上一个活的都没有"时刷，不做"时间到就刷"。
//   3. 飘字特效设上限，超了丢最旧的 —— 连招密集时它长得最快。
//
// 关卡流程：清完所有波次 → Boss 登场 → 打死 Boss → 进下一关。

import { createPlayer } from "../game/player.js";
import { createEnemy } from "../game/enemy.js";
import { createBoss } from "../game/boss.js";
import { createWaveRunner, MAX_ALIVE } from "../game/waves.js";
import { createPickups } from "../game/pickups.js";
import { LEVELS, levelById, levelIndex } from "../game/levels.js";
import { applyHit, activeHit, overlap, updateFloaters, drawFloaters } from "../game/combat.js";
import { weaponById } from "../game/weapons.js";
import { painterFor } from "../../vendor/pixelfx/src/core/index.js";
import { hex } from "../../vendor/pixelfx/src/core/color.js";
import * as R from "../fx/registry.js";

const HP_BACK = hex("#1d1a2a");
const HP_EDGE = hex("#3a3550");
const HP_P = hex("#6ee7a0");
const HP_E = hex("#ff5a4a");
const HP_BOSS = hex("#ff2a5a");
const TEXT = hex("#e8e4f4");
const DIM = hex("#6d6880");
const GOLD = hex("#ffc85a");
const PINK = hex("#f53cd1");

const COMBO_KEEP = 2.2;
const MAX_FLOATERS = 24;
const DEAD_LINGER = 1.2;
// 清完一波回多少血。实测不会躲的玩家打完 6 波要掉 30~50 点，
// 全靠地上掉的几颗心（每次 18 点、还未必捡得到）补不回来。
const WAVE_HEAL = 12;
const IDLE_INPUT = { held: () => false, pressed: () => false, take: () => false, peek: () => false, axis: 0, step() {}, endFrame() {} };

const MODS = {
  slash: R.slash,
  double: R.double,
  cleave: R.cleave,
  uppercut: R.uppercut,
  thrust: R.thrust,
  spearSweep: R.spearSweep,
  hammerSmash: R.hammerSmash,
  daggerFlurry: R.daggerFlurry,
  spinSlash: R.spinSlash,
  clawSwipe: R.clawSwipe,
};

export function createBattle(screen, time, startLevelId = "forge", opts = {}) {
  const audio = opts.audio ?? null;
  const save = opts.save ?? null;
  const onExit = opts.onExit ?? null;
  // 没有存档对象时用一个空壳，逻辑不用到处判空
  const saveAPI = save ?? { recordClear: () => false, recordRun: () => {}, tick: () => {}, flush: () => {}, get data() { return { best: 0, bestCombo: 0 }; } };

  let level = levelById(startLevelId);
  let G = level.groundY ?? screen.groundY;
  const W = screen.w;

  const player = createPlayer(MODS, 90, G);
  let runner = createWaveRunner(level.waves, MODS, G, W);
  const enemies = [];
  const floaters = [];
  const pickups = createPickups();
  let boss = null;

  let combo = 0;
  let comboT = 0;
  let score = 0;
  let bestCombo = 0;
  let phase = "fight"; // fight | boss | win | lose | allclear
  let phaseT = 0;
  let banner = "";
  let bannerT = 0;
  let weaponBanner = "";
  let weaponBannerT = 0;
  let lastWeapon = player.p.weapon;
  let bossSpawned = false;
  let dropSeed = 1;
  let lastBossPhase = 0;

  function popBanner(s, dur = 1.6) {
    banner = s;
    bannerT = dur;
  }

  function pushFloater(f) {
    floaters.push(f);
    while (floaters.length > MAX_FLOATERS) floaters.shift();
  }

  function loadLevel(id) {
    level = levelById(id);
    G = level.groundY ?? screen.groundY;
    runner = createWaveRunner(level.waves, MODS, G, W);
    enemies.length = 0;
    floaters.length = 0;
    pickups.clear();
    boss = null;
    bossSpawned = false;
    lastBossPhase = 0;
    dropSeed = 1;
    const p = player.p;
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
    p.hp = p.maxHp; // 换关回满血
    combo = 0;
    comboT = 0;
    phase = "fight";
    phaseT = 0;
  }

  return {
    player,
    enemies,
    floaters,
    pickups,
    get level() {
      return level;
    },
    get boss() {
      return boss;
    },
    get combo() {
      return combo;
    },
    get bestCombo() {
      return bestCombo;
    },
    get score() {
      return score;
    },
    get phase() {
      return phase;
    },
    get wave() {
      return { current: runner.current, total: runner.total };
    },

    /** 从第一关重开。 */
    reset() {
      score = 0;
      bestCombo = 0;
      loadLevel(LEVELS[0].id);
      banner = "";
      bannerT = 0;
      weaponBanner = "";
      weaponBannerT = 0;
      lastWeapon = player.p.weapon;
    },

    update(dt) {
      const p = player.p;
      phaseT += dt;
      if (bannerT > 0) bannerT -= dt;
      if (weaponBannerT > 0) weaponBannerT -= dt;
      saveAPI.tick(dt);

      // ---- 结算 / 过场：世界继续动，但不接输入
      if (phase === "win" || phase === "lose" || phase === "allclear") {
        player.update(dt, IDLE_INPUT, G, W);
        player.takeEvents();
        for (const e of enemies) e.update(dt, p, G);
        if (boss) boss.update(dt, p, G);
        updateFloaters(floaters, dt);
        pickups.update(dt, player);
        if (phaseT > 2.6) {
          if (phase === "win") {
            const next = LEVELS[levelIndex(level.id) + 1];
            if (next) {
              loadLevel(next.id);
              popBanner(next.name, 1.4);
            } else {
              phase = "allclear";
              phaseT = 0;
            }
          } else if (phase === "lose") {
            // 死了回标题，而不是原地重开第一关 —— 有存档之后"重开"应该是玩家的选择
            onExit?.("lose");
          } else {
            onExit?.("allclear");
          }
        }
        return;
      }

      player.update(dt, this.input, G, W);
      player.takeEvents();

      if (p.weapon !== lastWeapon) {
        lastWeapon = p.weapon;
        const w = weaponById(p.weapon);
        weaponBanner = w.tag;
        weaponBannerT = 1.8;
        audio?.swap();
      }

      // ---- 波次（Boss 出场后不再刷怪）
      const aliveCount = enemies.reduce((n, e) => n + (e.e.dead ? 0 : 1), 0);
      if (!bossSpawned) {
        const before = runner.current;
        for (const e of runner.update(dt, aliveCount)) enemies.push(e);
        // 清完一波回一点血。清版格斗的老规矩，也是唯一能让"不会躲的玩家"
        // 撑过一整关的办法——光靠地上掉的几颗心补不回来。
        if (runner.current > before && before > 0) {
          p.hp = Math.min(p.maxHp, p.hp + WAVE_HEAL);
          popBanner(`WAVE CLEAR  +${WAVE_HEAL} HP`, 1.0);
          audio?.pickup();
        }
      }

      // ---- Boss 登场：清完所有波次后
      if (!bossSpawned && runner.done && aliveCount === 0) {
        bossSpawned = true;
        // Boss 登场时把尸体清干净，别让玩家以为还有杂兵没打完
        enemies.length = 0;
        boss = createBoss(MODS, W + 30, G, 99);
        phase = "boss";
        popBanner("BOSS", 1.6);
      }

      for (const e of enemies) e.update(dt, p, G);
      for (let k = 0; k < 2; k++) for (const e of enemies) e.separate(enemies, p.x);
      if (boss) boss.update(dt, p, G);

      // 回收死透的杂兵
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        if (e.e.dead && e.e.deadT > DEAD_LINGER) enemies.splice(i, 1);
      }

      if (comboT > 0) {
        comboT -= dt;
        if (comboT <= 0) combo = 0;
      }

      // ---- 玩家攻击 → 敌人 / Boss
      const a = p.attack;
      const active = activeHit(a);
      if (active) {
        const hb = player.hitbox();
        if (hb) {
          // 杂兵
          for (const e of enemies) {
            if (e.e.dead) continue;
            if (!overlap(hb, e.box)) continue;
            const done = applyHit({
              attack: a, hit: active.hit, index: active.index,
              attacker: player, target: e, damage: hb.damage, time,
              floaters: { push: pushFloater }, sparkMod: R.hitSpark, numberMod: R.damageNumber,
            });
            if (done) {
              combo += 1;
              comboT = COMBO_KEEP;
              if (combo > bestCombo) bestCombo = combo;
              score += 10 + combo * 2;
              // 音效：命中先响，连击数越高再叠一个递升的"叮"
              audio?.hit(hb.heavy);
              if (combo >= 3 && combo % 3 === 0) audio?.combo(combo);
              if (e.e.dead) {
                score += e.e.K.score;
                popBanner(`+${e.e.K.score}`, 0.7);
                audio?.kill();
                // 掉落：每个死的怪都有机会掉东西
                pickups.drop(e.e.x, e.e.y, undefined, dropSeed++);
              }
            }
          }
          // Boss
          if (boss && !boss.e.dead && overlap(hb, boss.box)) {
            const done = applyHit({
              attack: a, hit: active.hit, index: active.index,
              attacker: player, target: boss, damage: hb.damage, time,
              floaters: { push: pushFloater },
              sparkMod: hb.heavy ? R.critHit : R.hitSpark,
              numberMod: R.damageNumber,
            });
            if (done) {
              combo += 1;
              comboT = COMBO_KEEP;
              if (combo > bestCombo) bestCombo = combo;
              score += 10 + combo * 2;
              if (hb.heavy) audio?.crit();
              else audio?.hit(false);
            }
          }
        }
      }

      // ---- 敌人 / Boss 攻击 → 玩家
      const hurtBy = (box, srcX) => {
        if (!box) return false;
        if (!overlap(box, player.box())) return false;
        const blocking = p.blocking;
        const dmg = player.hurt(box.damage, srcX, { push: 80, stun: 0.26, iframe: 0.6 });
        if (dmg > 0) {
          combo = 0;
          comboT = 0;
          time.hitstop(0.1, 0.14, 2);
          if (blocking) audio?.block();
          else audio?.hurt();
          return true;
        }
        return false;
      };
      for (const e of enemies) {
        if (e.e.dead) continue;
        const eh = e.hitbox();
        if (!eh) continue;
        if (e.e.attack?._playerHit) continue;
        if (hurtBy(eh, e.e.x) && e.e.attack) e.e.attack._playerHit = true;
      }
      if (boss && !boss.e.dead) {
        const bh = boss.hitbox();
        if (bh && !boss.e.attack?._playerHit) {
          if (hurtBy(bh, boss.e.x) && boss.e.attack) boss.e.attack._playerHit = true;
        }
      }

      updateFloaters(floaters, dt);

      // ---- 拾取物
      pickups.update(dt, player);
      for (const it of pickups.collect()) {
        audio?.pickup();
        if (it.kind === "heart") {
          p.hp = Math.min(p.maxHp, p.hp + it.K.value);
          popBanner(`+${it.K.value} HP`, 0.6);
        } else if (it.kind === "power") {
          // 势：直接把当前连击续上并加一档，短期爽感
          combo = Math.max(combo, 3) + 1;
          comboT = COMBO_KEEP;
          score += 50;
          popBanner("POWER", 0.6);
        } else {
          score += it.K.value;
          popBanner(`+${it.K.value}`, 0.6);
        }
      }

      // ---- Boss 阶段切换的音效
      if (boss && !boss.e.dead && boss.phaseIndex !== lastBossPhase) {
        lastBossPhase = boss.phaseIndex;
        if (lastBossPhase > 0) audio?.phase();
      }

      // ---- 胜负
      if (p.hp <= 0) {
        phase = "lose";
        phaseT = 0;
        popBanner("DEFEAT", 2.4);
        audio?.lose();
        saveAPI.recordRun(score, bestCombo);
        saveAPI.flush();
      } else if (boss && boss.e.dead && boss.e.deadT > 0.8) {
        score += boss.e.K.score;
        phase = "win";
        phaseT = 0;
        const isLast = levelIndex(level.id) + 1 >= LEVELS.length;
        popBanner(isLast ? "ALL CLEAR" : "STAGE CLEAR", 2.4);
        audio?.win();
        const unlockedNew = saveAPI.recordClear(levelIndex(level.id), score, bestCombo, LEVELS.length);
        if (unlockedNew) popBanner(isLast ? "ALL CLEAR" : "NEW STAGE UNLOCKED", 2.4);
        saveAPI.flush();
      }
    },

    draw(frame) {
      const p = player.p;

      player.drawFx(frame, "back");
      for (const e of enemies) e.drawFx(frame, "back");
      if (boss) boss.drawFx(frame, "back");

      for (const e of enemies) if (e.e.dead) e.draw(frame);
      for (const e of enemies) if (!e.e.dead) e.draw(frame);
      if (boss) boss.draw(frame);

      // 拾取物：画在角色之后、玩家之前，走过时不会被自己挡住
      pickups.draw(frame);

      player.draw(frame, time.clock);

      player.drawFx(frame, "front");
      for (const e of enemies) e.drawFx(frame, "front");
      if (boss) boss.drawFx(frame, "front");
      drawFloaters(floaters, frame);

      const P = painterFor(frame).place(0, 0, false, 0);
      P.lightK = 1;
      P.layer = "front";

      // 杂兵小血条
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

      // 关卡名 + 波次（放在第二行，避开血条）
      P.text(`${level.id.toUpperCase()}  W${runner.current}/${runner.total}`, 6, 16, DIM, { font: "mini" });

      // Boss 血条：第二行居中，宽度收窄避免和左边玩家血条打架
      if (boss && !boss.e.dead) {
        const bw = 140, bx = frame.w / 2 - bw / 2 + 20, by = 16;
        P.rect(bx - 1, by - 1, bw + 2, 6, HP_BACK);
        P.rect(bx, by, bw, 4, HP_EDGE);
        P.rect(bx, by, Math.max(0, Math.round((bw * boss.e.hp) / boss.e.maxHp)), 4, HP_BOSS);
        P.text(`OVERSEER ${boss.phaseName}`, bx + bw / 2, by + 7, TEXT, { font: "mini", align: "center" });
      }

      // 武器 + 特殊技冷却
      const wpn = weaponById(p.weapon);
      P.text(`[Q] ${wpn.tag}`, 6, frame.h - 30, TEXT, { font: "mini" });
      const cd = wpn.special.cooldown;
      const cdK = 1 - Math.max(0, p.specialCdT) / cd;
      P.rect(6, frame.h - 22, 40, 2, HP_BACK);
      P.rect(6, frame.h - 22, Math.round(40 * cdK), 2, cdK >= 1 ? GOLD : DIM);

      // 分数
      P.text(`${score}`, frame.w - 6, 6, GOLD, { font: "mini", align: "right" });

      // 连击
      if (combo > 1) {
        const k = Math.min(1, comboT / COMBO_KEEP);
        P.text(`${combo} HITS`, frame.w / 2, 8, PINK, { font: "mini", align: "center" });
        P.rect(frame.w / 2 - 30, 15, Math.round(60 * k), 1, PINK);
      }

      // 招式名
      if (player.attacking && p.attackStep) {
        P.text(p.attackStep.label ?? "", frame.w - 6, 16, TEXT, { font: "mini", align: "right" });
      }

      // 切武器提示
      if (weaponBannerT > 0 && weaponBanner) {
        P.text(weaponBanner, 6, frame.h - 38, GOLD, { font: "mini" });
      }

      // 横幅
      if (bannerT > 0) {
        const fade = bannerT > 0.4 ? 1 : bannerT / 0.4;
        P.text(banner, frame.w / 2, frame.h / 2 - 30, fade > 0.5 ? GOLD : DIM, { font: "big", align: "center", outline: 0xff000000 });
      }

      // 底部提示
      P.text("J ATK  U SPECIAL  Q WEAPON  L DASH  I BLOCK", frame.w / 2, frame.h - 9, DIM, { font: "mini", align: "center" });
    },

    debugLines() {
      const p = player.p;
      return [
        `state ${p.state} x ${p.x.toFixed(0)} hp ${p.hp}`,
        `enemies ${enemies.filter((e) => !e.e.dead).length}/${enemies.length} wave ${runner.current}/${runner.total}`,
        `boss ${boss ? `${boss.e.hp}/${boss.e.maxHp} p${boss.phaseName}` : "-"} phase ${phase}`,
        `wpn ${p.weapon} floaters ${floaters.length} maxAlive ${MAX_ALIVE}`,
      ];
    },
  };
}


