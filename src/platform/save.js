// 存档：进度、最高分、设置。平台层给 localStorage，小游戏换成 wx.setStorageSync 即可。
//
// 存档结构很小（几十字节），所以直接整块 JSON 存取，不做增量。

const KEY = "save";

const DEFAULTS = {
  v: 1, // 存档版本，将来改结构时用
  unlocked: 1, // 解锁到第几关（1 = 只解锁第一关）
  best: 0, // 最高分
  bestCombo: 0, // 最高连击
  clears: 0, // 通关次数
  muted: false,
};

export function createSave(storage) {
  let data = { ...DEFAULTS };
  try {
    const raw = storage.get(KEY);
    if (raw && typeof raw === "object") data = { ...DEFAULTS, ...raw };
  } catch {
    /* 存档坏了就从头来 */
  }

  let dirty = false;
  const mark = () => {
    dirty = true;
  };

  // 每秒最多写一次，避免每帧都碰 localStorage（同步 IO，会卡）
  let flushT = 0;

  return {
    get data() {
      return data;
    },
    get muted() {
      return !!data.muted;
    },
    setMuted(v) {
      data.muted = !!v;
      mark();
    },
    /** 通关了：解锁下一关、记最高分。返回是否解锁了新关卡。 */
    recordClear(levelIndex, score, combo, totalLevels) {
      const next = Math.min(totalLevels, levelIndex + 2);
      const unlockedNew = next > data.unlocked;
      data.unlocked = Math.max(data.unlocked, next);
      data.best = Math.max(data.best, score);
      data.bestCombo = Math.max(data.bestCombo, combo);
      data.clears += 1;
      mark();
      return unlockedNew;
    },
    /** 只是在关卡里死了：也记一下最高分/连击。 */
    recordRun(score, combo) {
      const b = data.best, c = data.bestCombo;
      data.best = Math.max(data.best, score);
      data.bestCombo = Math.max(data.bestCombo, combo);
      if (data.best !== b || data.bestCombo !== c) mark();
    },
    /** 每帧调用；内部限流到 ~1 秒一次，只有真改过才写。 */
    tick(dt) {
      flushT += dt;
      if (flushT < 1) return;
      flushT = 0;
      if (!dirty) return;
      dirty = false;
      try {
        storage.set(KEY, data);
      } catch {
        /* 写不进去就算了 */
      }
    },
    /** 立刻写（切关卡、页面隐藏时用）。 */
    flush() {
      if (!dirty) return;
      dirty = false;
      flushT = 0;
      try {
        storage.set(KEY, data);
      } catch {
        /* ignore */
      }
    },
    /** 清档（调试用）。 */
    wipe() {
      data = { ...DEFAULTS };
      mark();
      this.flush();
    },
  };
}
