// The tasks that the plus button offers. Change these to your own.
const CHOICES = ["Groceries", "Laundry", "Workout", "Take a walk", "Cook dinner", "Pay a bill", "Tidy up", "Call family", "Check email", "Appointment", "Run errands", "Read"];

const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);
const monthGrid = (year, month, firstWeekday = 0) => { const first = weekOf(dayAt(year, month, 1), firstWeekday)[0], weeks = Math.ceil((dayAt(year, month + 1, 1) - first) / 7); return Array.from({ length: weeks }, (_, w) => daysFrom(first + w * 7, 7).map(day => ({ day, n: partsOf(day).n, inMonth: partsOf(day).month === (month + 11) % 12 + 1 }))); };
const weekdayLabels = (locale, firstWeekday = 0, width = "narrow") => daysFrom(3 + firstWeekday, 7).map(day => sayDay(day, locale, { weekday: width }));

const GROUND = { light: "#99EBAA", dark: "#042F12" }, INK = { light: "#04270F", dark: "#E7F7E9" }, GRAY = { light: "#04270FBF", dark: "#E7F7E9B8" };
const ACCENT = { light: "#005725", dark: "#86DF9A" }, LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });

// An open task stays until it is ticked. A ticked one is gone the next day.
const todays = (state, day) => state.tasks.filter(x => x.done === null || x.done === day);
const read = ctx => { const day = dayOf(ctx.now, ctx.timeZone), tasks = todays(ctx.state, day); return { day, tasks, open: tasks.filter(x => x.done === null) }; };

widget = {
  layout: 2,
  initialState: { tasks: [], pick: null },   // tasks: {name, day, done: day or null}. pick: the family and day whose picker is open
  refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },
  actions: {
    tick(ctx, a) { const { day, tasks } = read(ctx); ctx.state.tasks = tasks.map(x => (x.name === a.name ? { ...x, done: x.done === null ? day : null } : x)); },
    choose(ctx, a) {
      const { day, tasks } = read(ctx);
      ctx.state.tasks = tasks.some(x => x.name === a.name) ? tasks.filter(x => x.name !== a.name) : [...tasks, { name: a.name, day, done: null }];
      ctx.state.pick = { family: ctx.family, day };
    },
    openPicker(ctx) { ctx.state.pick = { family: ctx.family, day: read(ctx).day }; },
    closePicker(ctx) { ctx.state.pick = null; },
  },
  render(ctx) {
    const f = ctx.family, small = f === "small", medium = f === "medium", wide = f === "extraWide", W = ctx.width - 32, H = ctx.height - 32;
    const { day, tasks, open } = read(ctx), first = ctx.units?.system === "us" ? 0 : 1, week = weekOf(day, first), say = o => sayDay(day, ctx.locale, o);
    const opened = ctx.state.pick?.family === f && ctx.state.pick.day === day, picking = opened || (!tasks.length && !small);
    const root = { containerBackground: { linear: [GROUND, GROUND] }, tint: ACCENT, color: INK, design: "rounded", lineGap: 3, padding: 4, align: "leading", spacing: 0, ...FULL };

    // The motif: a card with 7 index tabs, one for each day of the week. Today's stands up and joins the card.
    const key = (icon, label, action, hidden) => Button({ action, hidden }, Icon(icon, { label, font: 17, weight: "bold", color: ACCENT, width: 32, height: 32, background: GROUND, clip: "circle" }));
    const control = opened ? key("check", "Finish adding", "closePicker", !tasks.length && !small) : picking || !tasks.length ? null : key("plus", "Add tasks", "openPicker");
    const card = (w, h, tab, names, ...kids) => ZStack({ align: "top", width: w, height: h, margin: { horizontal: -4, top: -4, bottom: medium ? -4 : 0 } },
      HStack({ align: "bottom", spacing: 3, height: tab + 12, width: w - 28 }, week.map(d => ZStack({ align: "top", frameAlign: "top", maxWidth: "infinity", height: tab + (d === day ? 12 : 9), background: d === day ? ACCENT : { color: ACCENT, opacity: 0.25 }, cornerRadius: names ? 8 : 4 },
        names ? t(sayDay(d, ctx.locale, { weekday: "short" }), 13, d === day ? "bold" : "regular", { color: d === day ? GROUND : INK, height: tab - 2 }) : null))),
      ZStack({ width: w, height: h - tab, background: ACCENT, cornerRadius: 16, margin: { top: tab } }, kids));
    const on = (s, font, weight, o) => t(s, font, weight, { color: GROUND, minScale: 0.8, ...o });

    const row = h => x => Button({ action: "tick", args: { name: x.name } }, HStack({ spacing: small ? 8 : 12, height: h, maxWidth: "infinity" },
      Icon(x.done === null ? "square" : "check-square", { style: x.done === null ? "regular" : "fill", label: x.done === null ? "To do" : "Done", font: 20, color: x.done === null ? INK : ACCENT }),
      t(x.name, small ? 13 : 15, x.done === null ? "semibold" : "regular", { color: x.done === null ? INK : GRAY, ...LEFT }),
      x.day < day && !small && !medium ? t("since " + sayDay(x.day, ctx.locale, day - x.day < 7 ? { weekday: "short" } : { month: "short", day: "numeric" }), 13, "regular", { color: GRAY, fixedSize: true }) : null));
    const choice = h => name => { const has = tasks.some(x => x.name === name); return Button({ action: "choose", args: { name } }, HStack({ spacing: small ? 8 : 12, height: h, maxWidth: "infinity" },
      Icon(has ? "check" : "plus", { label: has ? "Added" : "Add", font: 17, weight: has ? "bold" : "regular", color: has ? ACCENT : GRAY, width: 24 }), t(name, small ? 13 : 15, has ? "bold" : "semibold", LEFT))); };
    const title = picking ? (small || medium ? "Add" : "Add tasks for today") : !open.length ? (medium ? "Done" : "All done") : small ? open.length + " left" : medium ? open.length + " to do" : count(open.length, "task") + " left";
    const top = small || medium ? 32 : 40, list = (room, n, o = {}) => List({ id: picking ? "choices" : "tasks", spacing: 0 }, Header({ height: top, ...o }, t(title, small || medium ? 13 : 17, "semibold", { minScale: 0.87, ...LEFT })),
      picking ? CHOICES.map(choice((room - top) / n)) : (small ? [...open, ...tasks.filter(x => x.done !== null)] : tasks).map(row((room - top) / n)));

    if (small && opened) return ZStack({ ...root, align: "topTrailing" }, VStack({ ...FULL, margin: { vertical: -4 } }, list(H, 3, { padding: { trailing: 36 } })),
      Button({ action: "closePicker", margin: { top: -4, trailing: -4 } }, Icon("check", { label: "Finish adding", font: 17, weight: "bold", color: GROUND, width: 32, height: 32, background: ACCENT, clip: "circle" })));
    if (small) return VStack(root,
      card(W, 58, 8, false, HStack({ spacing: 0, padding: { leading: 12, trailing: 8 }, ...FULL }, VStack({ align: "leading", spacing: 0, ...LEFT }, on(say({ weekday: "short" }), 15, "regular"), on(say({ month: "short", day: "numeric" }), 17, "bold", { accentable: true })), control)),
      tasks.length ? VStack({ ...FULL, margin: { bottom: -4 } }, list(H - 58, 1)) : VStack({ align: "leading", spacing: 0, ...FULL }, Spacer({ minLength: 0 }), t("No tasks yet", 13, "regular", { color: GRAY }), Spacer({ minLength: 0 }),
        Button({ action: "openPicker", margin: { horizontal: -4, bottom: -4 } }, t("Add a task", 15, "semibold", { color: GROUND, background: INK, clip: "capsule", height: 36, maxWidth: "infinity" }))));
    if (medium) return HStack({ ...root, align: "top", spacing: 20 },
      card(132, H, 12, false, VStack({ align: "leading", spacing: 0, padding: { horizontal: 12, vertical: 8 }, ...FULL, frameAlign: "leading" }, on(say({ weekday: "long" }), 15, "regular"),
        HStack({ spacing: 0, maxWidth: "infinity" }, on(partsOf(day).n, 48, "bold", { accentable: true, ...LEFT }), control), on(say({ month: "long" }), 15, "regular"))),
      VStack({ ...FULL, margin: { vertical: -4 } }, list(H, 3)));

    const head = w => card(w, 90, 26, true, HStack({ spacing: 8, padding: { leading: 16, trailing: 16 }, ...FULL }, on(say({ month: "long", day: "numeric" }), 28, "bold", { accentable: true, ...LEFT }), control));
    const now = partsOf(day), cell = (s, h, o = {}) => t(s, 13, "regular", { maxWidth: "infinity", height: h, ...o });
    const month = h => { const weeks = monthGrid(now.year, now.month, first), r = h / (weeks.length + 1);
      return VStack({ spacing: 0, height: h, maxWidth: "infinity" }, HStack({ spacing: 0 }, weekdayLabels(ctx.locale, first).map(s => cell(s, r, { color: GRAY }))),
        weeks.map(days => HStack({ spacing: 0 }, days.map(d => ZStack({ maxWidth: "infinity", height: r }, d.day === day ? Circle({ fill: ACCENT, width: 24, height: 24 }) : null,
          cell(d.n, r, { hidden: !d.inMonth, monospacedDigit: true, ...(d.day === day ? { color: GROUND, weight: "bold" } : {}) })))))); };
    const body = (room, n) => VStack({ ...FULL, margin: { bottom: -4 } }, list(room, n));
    if (wide) return HStack({ ...root, align: "top", spacing: 32 }, VStack({ spacing: 12, ...FULL }, head((W - 40) / 2 + 8), month(H - 110)), VStack({ ...FULL, margin: { vertical: -4 } }, list(H, 7)));
    if (f === "extraLarge") return VStack({ ...root, spacing: 8 }, head(W), month(176), body(H - 282, 5));
    return VStack({ ...root, spacing: 8 }, head(W), body(H - 98, 5));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const { tasks, open } = read(ctx); return tasks.length && !open.length ? Icon("check", { font: 28, weight: "bold", label: "All done" }) : VStack({ spacing: 0 }, Text(String(open.length), { font: 28, weight: "bold", lineLimit: 1, minScale: 0.6 }), Text("to do", { font: 13 })); },
    rectangular: ctx => { const { day, tasks, open } = read(ctx); return VStack({ align: "leading", spacing: 0, ...LEFT },
      Text(sayDay(day, ctx.locale), { font: 15, weight: "semibold", lineLimit: 1 }), Text(open.length ? open[0].name : tasks.length ? "All done" : "No tasks yet", { font: 15, lineLimit: 1 }),
      open.length ? Text(count(open.length, "task") + " left", { font: 15, color: "secondary", lineLimit: 1 }) : null); },
    inline: ctx => { const { tasks, open } = read(ctx); return Text(open.length ? count(open.length, "task") + " left" : tasks.length ? "All tasks done" : "No tasks yet"); },
  },
};
