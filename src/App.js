import React, { useEffect, useMemo, useState } from "react";

/**
 * Clean Budget — v7
 * Changes:
 * - Removed the entire "Show/Hide sections" UI + logic.
 * - Categories are always available via the "Add bill" form (including New Category).
 * - Credit Cards: choose how many cards you pay, each can be monthly or one-time.
 * - Month tab stays clean: Income (if entered), grouped bills, Credit Cards (if any), Roth (if any).
 */

const KEY = "cleanBudget.recurring.v7";

const DEFAULT_CATEGORIES = [
  "Subscriptions",
  "Mortgage",
  "Utilities",
  "Car Payment",
  "School Loans",
  "Other",
];

const money = (n) =>
  (Number.isFinite(n) ? n : 0).toLocaleString(undefined, {
    style: "currency",
    currency: "USD",
  });

const clampMoneyInput = (s) => {
  if (s === "") return "";
  const cleaned = s.replace(/[^0-9.]/g, "");
  const parts = cleaned.split(".");
  if (parts.length > 2) return parts[0] + "." + parts.slice(1).join("");
  const a = parts[0];
  const b = parts[1];
  return b === undefined ? a : `${a}.${b.slice(0, 2)}`;
};

const safeId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const ymFromDate = (d = new Date()) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
};

const ordinal = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return "—";
  const mod100 = v % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${v}th`;
  const mod10 = v % 10;
  if (mod10 === 1) return `${v}st`;
  if (mod10 === 2) return `${v}nd`;
  if (mod10 === 3) return `${v}rd`;
  return `${v}th`;
};

function parseISODateLocal(iso) {
  if (!iso || typeof iso !== "string") return null;
  const m = iso.match(/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(y, mo, d);
  return Number.isFinite(dt.getTime()) ? dt : null;
}

function toISODateLocal(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function monthStartEnd(activeMonth) {
  const m = String(activeMonth || "").match(/^([0-9]{4})-([0-9]{2})$/);
  if (!m) {
    const now = new Date();
    return {
      start: new Date(now.getFullYear(), now.getMonth(), 1),
      end: new Date(now.getFullYear(), now.getMonth() + 1, 0),
    };
  }
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  return { start: new Date(y, mo, 1), end: new Date(y, mo + 1, 0) };
}

function scheduleDatesInMonth({ firstDate, frequency }, activeMonth) {
  const first = parseISODateLocal(firstDate);
  if (!first) return [];

  const { start, end } = monthStartEnd(activeMonth);

  let stepMs = 0;
  if (frequency === "biweekly") stepMs = 14 * 24 * 60 * 60 * 1000;
  else if (frequency === "weekly") stepMs = 7 * 24 * 60 * 60 * 1000;

  if (frequency === "monthly") {
    const day = first.getDate();
    const y = start.getFullYear();
    const m = start.getMonth();
    const lastDay = new Date(y, m + 1, 0).getDate();
    const d = new Date(y, m, Math.min(day, lastDay));
    return [toISODateLocal(d)];
  }

  let d = new Date(first.getTime());
  while (d.getTime() > start.getTime()) d = new Date(d.getTime() - stepMs);
  while (d.getTime() < start.getTime()) d = new Date(d.getTime() + stepMs);

  const out = [];
  while (d.getTime() <= end.getTime()) {
    out.push(toISODateLocal(d));
    d = new Date(d.getTime() + stepMs);
  }
  return out;
}

function sum(nums) {
  return nums.reduce((a, v) => a + (Number(v) || 0), 0);
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "8px 12px",
        borderRadius: 999,
        border: "1px solid #ddd",
        background: active ? "#111" : "#fff",
        color: active ? "#fff" : "#111",
        fontWeight: 800,
      }}
    >
      {children}
    </button>
  );
}

function Metric({ label, value, accent }) {
  return (
    <div
      style={{
        border: "1px solid #ddd",
        borderRadius: 16,
        padding: 12,
        background: "white",
        flex: 1,
        minWidth: 220,
      }}
    >
      <div style={{ fontSize: 12, color: "#666" }}>{label}</div>
      <div
        style={{
          fontSize: 22,
          fontWeight: 900,
          color: accent ? "crimson" : "#111",
          marginTop: 6,
        }}
      >
        {value}
      </div>
    </div>
  );
}

function SmallPill({ children }) {
  return (
    <span
      style={{
        border: "1px solid #eee",
        borderRadius: 999,
        padding: "4px 10px",
        background: "#fff",
        fontSize: 12,
      }}
    >
      {children}
    </span>
  );
}

function Section({ title, right, children }) {
  return (
    <div
      style={{
        border: "1px solid #ddd",
        borderRadius: 16,
        padding: 12,
        background: "white",
        marginTop: 12,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 10,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <div style={{ fontWeight: 900 }}>{title}</div>
        {right ? <div>{right}</div> : null}
      </div>
      <div style={{ marginTop: 10 }}>{children}</div>
    </div>
  );
}

function Row({ left, right }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        gap: 10,
        alignItems: "center",
        padding: "10px 10px",
        border: "1px solid #eee",
        borderRadius: 14,
      }}
    >
      <div style={{ minWidth: 0 }}>{left}</div>
      <div style={{ fontWeight: 900 }}>{right}</div>
    </div>
  );
}

function makeCard(i) {
  return {
    id: safeId(),
    name: `Card ${i + 1}`,
    mode: "one-time", // 'monthly' | 'one-time'
    monthlyAmount: "",
    monthlyDueDay: "",
    oneTimeAmount: "",
    oneTimeDate: new Date().toISOString().slice(0, 10),
  };
}

export default function App() {
  const [tab, setTab] = useState("month");
  const [activeMonth, setActiveMonth] = useState(ymFromDate());

  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);

  // Bills/Expenses
  const [expenses, setExpenses] = useState([]);

  // Paid flags (checkboxes in Month tab)
  // { [YYYY-MM]: { expenses:{[id]:bool}, creditCards:{[id]:bool}, roth: bool } }
  const [paidByMonth, setPaidByMonth] = useState({});

  // Income schedules
  const [meIncome, setMeIncome] = useState({
    frequency: "biweekly",
    firstDate: new Date().toISOString().slice(0, 10),
  });
  const [spouseEnabled, setSpouseEnabled] = useState(false);
  const [spouseIncome, setSpouseIncome] = useState({
    frequency: "biweekly",
    firstDate: new Date().toISOString().slice(0, 10),
  });

  // Pay amounts by month -> person -> date -> amountStr
  const [payByMonth, setPayByMonth] = useState({});

  // Credit cards (multi)
  const [creditCards, setCreditCards] = useState(() => []);

  // Roth settings (simple)
  const [roth, setRoth] = useState({
    enabled: true,
    mode: "one-time", // 'one-time' | 'monthly' | 'per-paycheck'
    monthlyMe: "",
    monthlySpouse: "",
    perPayMe: "",
    perPaySpouse: "",
  });

  // Roth one-time entries per month:
  // { [YYYY-MM]: [{id, who:'me'|'spouse', date:'YYYY-MM-DD', amount:'', note:''}] }
  const [rothOneTimeByMonth, setRothOneTimeByMonth] = useState({});

  // Month tab Roth view selector
  const [rothView, setRothView] = useState("both"); // me | spouse | both

  // Forms
  const [expForm, setExpForm] = useState({
    name: "",
    amount: "",
    frequency: "monthly",
    dueDay: "",
    dueMonth: "",
    category: "Subscriptions",
    newCategory: "",
  });

  const [editingExpId, setEditingExpId] = useState(null);
  const [editExpDraft, setEditExpDraft] = useState(null);

  const [rothEntryForm, setRothEntryForm] = useState({
    who: "me",
    date: new Date().toISOString().slice(0, 10),
    amount: "",
    note: "",
  });

  // Load
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const p = JSON.parse(raw);

      if (p.tab) setTab(p.tab);
      if (p.activeMonth) setActiveMonth(p.activeMonth);
      if (Array.isArray(p.categories) && p.categories.length) setCategories(p.categories);
      if (Array.isArray(p.expenses)) setExpenses(p.expenses);
      if (p.paidByMonth) setPaidByMonth(p.paidByMonth);

      if (p.meIncome) setMeIncome(p.meIncome);
      if (typeof p.spouseEnabled === "boolean") setSpouseEnabled(p.spouseEnabled);
      if (p.spouseIncome) setSpouseIncome(p.spouseIncome);

      if (p.payByMonth) setPayByMonth(p.payByMonth);

      if (Array.isArray(p.creditCards)) setCreditCards(p.creditCards);

      if (p.roth) setRoth(p.roth);
      if (p.rothOneTimeByMonth) setRothOneTimeByMonth(p.rothOneTimeByMonth);
      if (p.rothView) setRothView(p.rothView);
    } catch {}
  }, []);

  // Save
  useEffect(() => {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({
          tab,
          activeMonth,
          categories,
          expenses,
          paidByMonth,
          meIncome,
          spouseEnabled,
          spouseIncome,
          payByMonth,
          creditCards,
          roth,
          rothOneTimeByMonth,
          rothView,
        })
      );
    } catch {}
  }, [
    tab,
    activeMonth,
    categories,
    expenses,
    paidByMonth,
    meIncome,
    spouseEnabled,
    spouseIncome,
    payByMonth,
    creditCards,
    roth,
    rothOneTimeByMonth,
    rothView,
  ]);

  // ===== Month computations =====
  const monthPaid = paidByMonth[activeMonth] || { expenses: {}, creditCards: {}, roth: false };

  const dueMonthNum = useMemo(() => Number((activeMonth || "").slice(5, 7)) || 0, [activeMonth]);

  const dueExpensesAll = useMemo(() => {
    return expenses.filter((e) => {
      if (e.frequency === "monthly") return true;
      if (e.frequency === "annual") return Number(e.dueMonth) === Number(dueMonthNum);
      return false;
    });
  }, [expenses, dueMonthNum]);

  const billsByCategory = useMemo(() => {
    const map = {};
    for (const e of dueExpensesAll) {
      const cat = e.category || "Other";
      if (!map[cat]) map[cat] = [];
      map[cat].push(e);
    }
    for (const cat of Object.keys(map)) {
      map[cat].sort(
        (a, b) =>
          (Number(a.dueDay) || 0) - (Number(b.dueDay) || 0) ||
          String(a.name).localeCompare(String(b.name))
      );
    }
    return map;
  }, [dueExpensesAll]);

  // Income
  const mePayDates = useMemo(() => scheduleDatesInMonth(meIncome, activeMonth), [meIncome, activeMonth]);
  const spousePayDates = useMemo(
    () => (spouseEnabled ? scheduleDatesInMonth(spouseIncome, activeMonth) : []),
    [spouseEnabled, spouseIncome, activeMonth]
  );

  const payMapMe = (payByMonth[activeMonth] && payByMonth[activeMonth].me) || {};
  const payMapSpouse = (payByMonth[activeMonth] && payByMonth[activeMonth].spouse) || {};

  const meIncomeTotal = useMemo(() => sum(Object.values(payMapMe).map((v) => Number(v) || 0)), [payMapMe]);
  const spouseIncomeTotal = useMemo(() => sum(Object.values(payMapSpouse).map((v) => Number(v) || 0)), [payMapSpouse]);
  const totalIncome = meIncomeTotal + spouseIncomeTotal;
  const hasAnyIncome = totalIncome > 0;

  function setPayAmount(who, date, val) {
    setPayByMonth((prev) => {
      const next = { ...prev };
      const entry = next[activeMonth] || { me: {}, spouse: {} };
      const personMap = { ...(entry[who] || {}) };
      if (val === "" || Number(val) === 0) delete personMap[date];
      else personMap[date] = val;
      next[activeMonth] = { ...entry, [who]: personMap };
      return next;
    });
  }

  // Credit cards month totals
  const cardsWithAmountThisMonth = useMemo(() => {
    const out = [];
    for (const c of creditCards) {
      let amt = 0;
      if (c.mode === "monthly") {
        amt = Number(c.monthlyAmount) || 0;
      } else {
        const dt = String(c.oneTimeDate || "");
        if (dt.startsWith(activeMonth)) amt = Number(c.oneTimeAmount) || 0;
      }
      if (amt > 0) out.push({ ...c, amountForMonth: amt });
    }
    return out;
  }, [creditCards, activeMonth]);

  const creditCardTotal = useMemo(() => sum(cardsWithAmountThisMonth.map((c) => c.amountForMonth)), [cardsWithAmountThisMonth]);

  // Bills total
  const billsTotal = useMemo(() => {
    let t = 0;
    for (const e of dueExpensesAll) t += Number(e.amount) || 0;
    return t;
  }, [dueExpensesAll]);

  // Roth totals
  const rothEntriesThisMonth = useMemo(() => {
    return (rothOneTimeByMonth[activeMonth] || []).slice().sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  }, [rothOneTimeByMonth, activeMonth]);

  const rothTotals = useMemo(() => {
    const base = { me: 0, spouse: 0, both: 0 };
    if (!roth.enabled) return base;

    if (roth.mode === "monthly") {
      const me = Number(roth.monthlyMe) || 0;
      const sp = spouseEnabled ? Number(roth.monthlySpouse) || 0 : 0;
      return { me, spouse: sp, both: me + sp };
    }

    if (roth.mode === "per-paycheck") {
      const perMe = Number(roth.perPayMe) || 0;
      const perSp = spouseEnabled ? Number(roth.perPaySpouse) || 0 : 0;
      const me = perMe * mePayDates.length;
      const sp = perSp * spousePayDates.length;
      return { me, spouse: sp, both: me + sp };
    }

    // one-time
    let me = 0;
    let sp = 0;
    for (const x of rothEntriesThisMonth) {
      const amt = Number(x.amount) || 0;
      if (x.who === "me") me += amt;
      if (x.who === "spouse") sp += amt;
    }
    if (!spouseEnabled) sp = 0;
    return { me, spouse: sp, both: me + sp };
  }, [
    roth.enabled,
    roth.mode,
    roth.monthlyMe,
    roth.monthlySpouse,
    roth.perPayMe,
    roth.perPaySpouse,
    rothEntriesThisMonth,
    spouseEnabled,
    mePayDates.length,
    spousePayDates.length,
  ]);

  const rothShown =
    rothView === "me" ? rothTotals.me : rothView === "spouse" ? rothTotals.spouse : rothTotals.both;

  const showRothInMonth = roth.enabled && rothTotals.both > 0;

  const totalExpenses = billsTotal + creditCardTotal + (showRothInMonth ? rothTotals.both : 0);
  const leftover = totalIncome - totalExpenses;

  // ===== Actions =====
  function toggleExpensePaid(id) {
    setPaidByMonth((prev) => {
      const next = { ...prev };
      const entry = next[activeMonth] || { expenses: {}, creditCards: {}, roth: false };
      const ep = { ...(entry.expenses || {}) };
      ep[id] = !ep[id];
      next[activeMonth] = { ...entry, expenses: ep };
      return next;
    });
  }

  function toggleCardPaid(cardId) {
    setPaidByMonth((prev) => {
      const next = { ...prev };
      const entry = next[activeMonth] || { expenses: {}, creditCards: {}, roth: false };
      const cc = { ...(entry.creditCards || {}) };
      cc[cardId] = !cc[cardId];
      next[activeMonth] = { ...entry, creditCards: cc };
      return next;
    });
  }

  function toggleRothPaid() {
    setPaidByMonth((prev) => {
      const next = { ...prev };
      const entry = next[activeMonth] || { expenses: {}, creditCards: {}, roth: false };
      next[activeMonth] = { ...entry, roth: !entry.roth };
      return next;
    });
  }

  function addCategoryIfNeeded(cat) {
    const c = String(cat || "").trim();
    if (!c) return;
    setCategories((prev) => (prev.includes(c) ? prev : [...prev, c]));
  }

  function addExpense() {
    const name = String(expForm.name || "").trim();
    const amount = Number(expForm.amount);
    const dueDay = Number(expForm.dueDay);

    let category = expForm.category;
    if (category === "__new__") {
      category = String(expForm.newCategory || "").trim();
      if (!category) return;
      addCategoryIfNeeded(category);
    }
    if (!category) category = "Other";

    if (!name) return;
    if (!Number.isFinite(amount) || amount <= 0) return;
    if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 31) return;

    let dueMonth = "";
    if (expForm.frequency === "annual") {
      const dm = Number(expForm.dueMonth);
      if (!Number.isFinite(dm) || dm < 1 || dm > 12) return;
      dueMonth = dm;
    }

    setExpenses((prev) => [
      ...prev,
      {
        id: safeId(),
        name,
        amount: Math.round(amount * 100) / 100,
        frequency: expForm.frequency,
        dueDay,
        dueMonth: dueMonth || "",
        category,
      },
    ]);

    setExpForm((p) => ({
      ...p,
      name: "",
      amount: "",
      dueDay: "",
      dueMonth: "",
      newCategory: "",
      category: p.category === "__new__" ? category : p.category,
    }));
  }

  function startEditExpense(e) {
    setEditingExpId(e.id);
    setEditExpDraft({
      ...e,
      amount: String(e.amount ?? ""),
      dueDay: String(e.dueDay ?? ""),
      dueMonth: String(e.dueMonth ?? ""),
      category: e.category || "Other",
    });
    addCategoryIfNeeded(e.category || "Other");
  }

  function cancelEditExpense() {
    setEditingExpId(null);
    setEditExpDraft(null);
  }

  function saveEditExpense() {
    if (!editExpDraft) return;
    const name = String(editExpDraft.name || "").trim();
    const amount = Number(editExpDraft.amount);
    const dueDay = Number(editExpDraft.dueDay);
    const category = String(editExpDraft.category || "Other").trim() || "Other";
    addCategoryIfNeeded(category);

    if (!name) return;
    if (!Number.isFinite(amount) || amount <= 0) return;
    if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 31) return;

    let dueMonth = "";
    if (editExpDraft.frequency === "annual") {
      const dm = Number(editExpDraft.dueMonth);
      if (!Number.isFinite(dm) || dm < 1 || dm > 12) return;
      dueMonth = dm;
    }

    setExpenses((prev) =>
      prev.map((e) =>
        e.id === editExpDraft.id
          ? {
              ...e,
              name,
              amount: Math.round(amount * 100) / 100,
              frequency: editExpDraft.frequency,
              dueDay,
              dueMonth: dueMonth || "",
              category,
            }
          : e
      )
    );

    cancelEditExpense();
  }

  function deleteExpense(id) {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    setPaidByMonth((prev) => {
      const next = { ...prev };
      for (const m of Object.keys(next)) {
        const entry = next[m];
        if (entry?.expenses?.[id]) {
          const ep = { ...entry.expenses };
          delete ep[id];
          next[m] = { ...entry, expenses: ep };
        }
      }
      return next;
    });
  }

  // Roth one-time entries actions
  function addRothOneTimeEntry() {
    const who = rothEntryForm.who;
    if (who === "spouse" && !spouseEnabled) return;

    const date = String(rothEntryForm.date || "");
    if (!date || !date.startsWith(activeMonth)) return;

    const amount = Number(rothEntryForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) return;

    const note = String(rothEntryForm.note || "").trim();

    setRothOneTimeByMonth((prev) => {
      const next = { ...prev };
      const arr = [...(next[activeMonth] || [])];
      arr.push({
        id: safeId(),
        who,
        date,
        amount: String(Math.round(amount * 100) / 100),
        note,
      });
      next[activeMonth] = arr;
      return next;
    });

    setRothEntryForm((p) => ({ ...p, amount: "", note: "" }));
  }

  function deleteRothOneTimeEntry(id) {
    setRothOneTimeByMonth((prev) => {
      const next = { ...prev };
      next[activeMonth] = (next[activeMonth] || []).filter((x) => x.id !== id);
      return next;
    });
  }

  function resetAll() {
    try {
      localStorage.removeItem(KEY);
    } catch {}
    window.location.reload();
  }

  // Credit cards: set count
  function setCardCount(n) {
    const count = Math.max(0, Math.min(10, Number(n) || 0));
    setCreditCards((prev) => {
      const next = [...prev];
      if (next.length === count) return next;

      if (next.length < count) {
        for (let i = next.length; i < count; i++) next.push(makeCard(i));
        return next;
      }

      // shrink
      return next.slice(0, count);
    });
  }

  // ===== UI =====
  const pageStyle = {
    minHeight: "100vh",
    background: "#f6f6f7",
    padding: 16,
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto",
  };
  const wrapStyle = { maxWidth: 980, margin: "0 auto" };

  const allCats = useMemo(() => {
    // ensure categories include any existing bill categories
    const set = new Set(categories);
    for (const e of expenses) set.add(e.category || "Other");
    return Array.from(set);
  }, [categories, expenses]);

  return (
    <div style={pageStyle}>
      <div style={wrapStyle}>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 22, fontWeight: 900 }}>Clean Budget</div>
            <div style={{ color: "#666", fontSize: 13, marginTop: 4 }}>
              Setup is where you input. Month stays clean.
            </div>
          </div>

          <div style={{ marginLeft: "auto", display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
            <label>
              <div style={{ fontSize: 12, color: "#666" }}>Month</div>
              <input type="month" value={activeMonth} onChange={(e) => setActiveMonth(e.target.value)} />
            </label>
            <button
              onClick={resetAll}
              style={{
                color: "crimson",
                border: "1px solid #ddd",
                borderRadius: 10,
                padding: "8px 10px",
                background: "#fff",
                fontWeight: 700,
              }}
            >
              Reset
            </button>
          </div>
        </div>

        <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
          <TabButton active={tab === "month"} onClick={() => setTab("month")}>
            Month
          </TabButton>
          <TabButton active={tab === "setup"} onClick={() => setTab("setup")}>
            Setup
          </TabButton>
        </div>

        {/* MONTH TAB */}
        {tab === "month" ? (
          <>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
              <Metric label="Income (combined)" value={money(totalIncome)} />
              <Metric label="Total expenses" value={money(totalExpenses)} />
              <Metric label="Leftover" value={money(leftover)} accent={leftover < 0} />
            </div>

            {/* Income only shows if any money entered */}
            {hasAnyIncome ? (
              <Section title="Income received" right={<SmallPill>{money(totalIncome)}</SmallPill>}>
                <div style={{ display: "grid", gap: 8 }}>
                  <Row left="Me" right={money(meIncomeTotal)} />
                  {spouseEnabled ? <Row left="Spouse" right={money(spouseIncomeTotal)} /> : null}
                </div>
              </Section>
            ) : null}

            {/* Bills grouped */}
            {allCats
              .slice()
              .sort((a, b) => String(a).localeCompare(String(b)))
              .map((cat) => {
                const items = billsByCategory[cat] || [];
                if (items.length === 0) return null;

                const groupTotal = sum(items.map((e) => Number(e.amount) || 0));

                return (
                  <Section key={cat} title={cat} right={<SmallPill>{money(groupTotal)}</SmallPill>}>
                    <div style={{ display: "grid", gap: 8 }}>
                      {items.map((e) => {
                        const paid = !!(monthPaid.expenses || {})[e.id];
                        return (
                          <Row
                            key={e.id}
                            left={
                              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                <input type="checkbox" checked={paid} onChange={() => toggleExpensePaid(e.id)} />
                                <div>
                                  <div style={{ fontWeight: 900, textDecoration: paid ? "line-through" : "none" }}>
                                    {e.name}
                                  </div>
                                  <div style={{ fontSize: 12, color: "#666" }}>
                                    Due {ordinal(e.dueDay)}
                                    {e.frequency === "annual" ? ` • annual (month ${e.dueMonth})` : ""}
                                  </div>
                                </div>
                              </div>
                            }
                            right={money(Number(e.amount) || 0)}
                          />
                        );
                      })}
                    </div>
                  </Section>
                );
              })}

            {/* Credit Cards */}
            {creditCardTotal > 0 ? (
              <Section title="Credit Cards" right={<SmallPill>{money(creditCardTotal)}</SmallPill>}>
                <div style={{ display: "grid", gap: 8 }}>
                  {cardsWithAmountThisMonth.map((c) => {
                    const paid = !!(monthPaid.creditCards || {})[c.id];
                    return (
                      <Row
                        key={c.id}
                        left={
                          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                            <input type="checkbox" checked={paid} onChange={() => toggleCardPaid(c.id)} />
                            <div>
                              <div style={{ fontWeight: 900 }}>{c.name || "Credit Card"}</div>
                              <div style={{ fontSize: 12, color: "#666" }}>
                                {c.mode === "monthly"
                                  ? `Monthly • Due ${ordinal(c.monthlyDueDay || "—")}`
                                  : `One-time • ${String(c.oneTimeDate || "—")}`}
                              </div>
                            </div>
                          </div>
                        }
                        right={money(c.amountForMonth)}
                      />
                    );
                  })}
                </div>
              </Section>
            ) : null}

            {/* Roth display */}
            {showRothInMonth ? (
              <Section title="Roth IRA" right={<SmallPill>{money(rothShown)}</SmallPill>}>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                  {["me", "spouse", "both"].map((k) => {
                    const label = k === "me" ? "Me" : k === "spouse" ? "Spouse" : "Both";
                    const disabled = k === "spouse" && !spouseEnabled;
                    const active = rothView === k;
                    return (
                      <button
                        key={k}
                        onClick={() => !disabled && setRothView(k)}
                        disabled={disabled}
                        style={{
                          padding: "8px 10px",
                          borderRadius: 999,
                          border: "1px solid #ddd",
                          background: active ? "#111" : "#fff",
                          color: active ? "#fff" : "#111",
                          fontWeight: 800,
                          opacity: disabled ? 0.5 : 1,
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <Row
                  left={
                    <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                      <input type="checkbox" checked={!!monthPaid.roth} onChange={toggleRothPaid} />
                      <div>
                        <div style={{ fontWeight: 900 }}>Roth contributions ({roth.mode})</div>
                        <div style={{ fontSize: 12, color: "#666" }}>
                          Me: {money(rothTotals.me)} {spouseEnabled ? ` • Spouse: ${money(rothTotals.spouse)}` : ""}
                        </div>
                      </div>
                    </div>
                  }
                  right={money(rothShown)}
                />
              </Section>
            ) : null}
          </>
        ) : null}

        {/* SETUP TAB */}
        {tab === "setup" ? (
          <>
            <Section title="Income setup (enter paycheck amounts here)">
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 12 }}>
                <div style={{ border: "1px solid #eee", borderRadius: 14, padding: 12 }}>
                  <div style={{ fontWeight: 900, marginBottom: 8 }}>Me</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
                    <label>
                      <div style={{ fontSize: 12, color: "#666" }}>Frequency</div>
                      <select
                        value={meIncome.frequency}
                        onChange={(e) => setMeIncome((p) => ({ ...p, frequency: e.target.value }))}
                      >
                        <option value="weekly">Weekly</option>
                        <option value="biweekly">Biweekly</option>
                        <option value="monthly">Monthly</option>
                      </select>
                    </label>
                    <label>
                      <div style={{ fontSize: 12, color: "#666" }}>First payday</div>
                      <input
                        type="date"
                        value={meIncome.firstDate}
                        onChange={(e) => setMeIncome((p) => ({ ...p, firstDate: e.target.value }))}
                      />
                    </label>
                  </div>

                  <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                    {mePayDates.map((d) => (
                      <div key={d} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <SmallPill>{d}</SmallPill>
                        <input
                          inputMode="decimal"
                          placeholder="amount"
                          value={payMapMe[d] || ""}
                          onChange={(e) => setPayAmount("me", d, clampMoneyInput(e.target.value))}
                          style={{ flex: 1 }}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ border: "1px solid #eee", borderRadius: 14, padding: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                    <div style={{ fontWeight: 900 }}>Spouse</div>
                    <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <input type="checkbox" checked={spouseEnabled} onChange={(e) => setSpouseEnabled(e.target.checked)} />
                      <span style={{ fontSize: 13 }}>Include spouse income</span>
                    </label>
                  </div>

                  {!spouseEnabled ? (
                    <div style={{ color: "#666", marginTop: 10 }}>Turn on spouse income to enter their paychecks.</div>
                  ) : (
                    <>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                          gap: 10,
                          marginTop: 10,
                        }}
                      >
                        <label>
                          <div style={{ fontSize: 12, color: "#666" }}>Frequency</div>
                          <select
                            value={spouseIncome.frequency}
                            onChange={(e) => setSpouseIncome((p) => ({ ...p, frequency: e.target.value }))}
                          >
                            <option value="weekly">Weekly</option>
                            <option value="biweekly">Biweekly</option>
                            <option value="monthly">Monthly</option>
                          </select>
                        </label>
                        <label>
                          <div style={{ fontSize: 12, color: "#666" }}>First payday</div>
                          <input
                            type="date"
                            value={spouseIncome.firstDate}
                            onChange={(e) => setSpouseIncome((p) => ({ ...p, firstDate: e.target.value }))}
                          />
                        </label>
                      </div>

                      <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                        {spousePayDates.map((d) => (
                          <div key={d} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <SmallPill>{d}</SmallPill>
                            <input
                              inputMode="decimal"
                              placeholder="amount"
                              value={payMapSpouse[d] || ""}
                              onChange={(e) => setPayAmount("spouse", d, clampMoneyInput(e.target.value))}
                              style={{ flex: 1 }}
                            />
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </Section>

            <Section title="Credit Cards (how many + monthly/one-time each)">
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
                <label>
                  <div style={{ fontSize: 12, color: "#666" }}>How many cards are you paying?</div>
                  <select value={creditCards.length} onChange={(e) => setCardCount(e.target.value)}>
                    {Array.from({ length: 11 }, (_, i) => i).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <div style={{ fontSize: 12, color: "#666", alignSelf: "end" }}>
                  One-time cards only show on Month tab if the date is inside the selected month.
                </div>
              </div>

              {creditCards.length === 0 ? (
                <div style={{ marginTop: 10, color: "#666" }}>No credit cards set.</div>
              ) : (
                <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                  {creditCards.map((c, idx) => (
                    <div key={c.id} style={{ border: "1px solid #eee", borderRadius: 14, padding: 12 }}>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                        <label>
                          <div style={{ fontSize: 12, color: "#666" }}>Card name</div>
                          <input
                            value={c.name || ""}
                            onChange={(e) =>
                              setCreditCards((prev) =>
                                prev.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x))
                              )
                            }
                            placeholder={`Card ${idx + 1}`}
                          />
                        </label>

                        <label>
                          <div style={{ fontSize: 12, color: "#666" }}>Payment type</div>
                          <select
                            value={c.mode}
                            onChange={(e) =>
                              setCreditCards((prev) =>
                                prev.map((x) => (x.id === c.id ? { ...x, mode: e.target.value } : x))
                              )
                            }
                          >
                            <option value="monthly">Monthly</option>
                            <option value="one-time">One-time</option>
                          </select>
                        </label>

                        {c.mode === "monthly" ? (
                          <>
                            <label>
                              <div style={{ fontSize: 12, color: "#666" }}>Monthly amount</div>
                              <input
                                inputMode="decimal"
                                value={c.monthlyAmount || ""}
                                onChange={(e) =>
                                  setCreditCards((prev) =>
                                    prev.map((x) =>
                                      x.id === c.id ? { ...x, monthlyAmount: clampMoneyInput(e.target.value) } : x
                                    )
                                  )
                                }
                                placeholder="0.00"
                              />
                            </label>
                            <label>
                              <div style={{ fontSize: 12, color: "#666" }}>Due day (1–31)</div>
                              <input
                                inputMode="numeric"
                                value={c.monthlyDueDay || ""}
                                onChange={(e) =>
                                  setCreditCards((prev) =>
                                    prev.map((x) =>
                                      x.id === c.id
                                        ? { ...x, monthlyDueDay: e.target.value.replace(/[^0-9]/g, "").slice(0, 2) }
                                        : x
                                    )
                                  )
                                }
                                placeholder="e.g. 15"
                              />
                            </label>
                          </>
                        ) : (
                          <>
                            <label>
                              <div style={{ fontSize: 12, color: "#666" }}>One-time date</div>
                              <input
                                type="date"
                                value={c.oneTimeDate || ""}
                                onChange={(e) =>
                                  setCreditCards((prev) =>
                                    prev.map((x) => (x.id === c.id ? { ...x, oneTimeDate: e.target.value } : x))
                                  )
                                }
                              />
                            </label>
                            <label>
                              <div style={{ fontSize: 12, color: "#666" }}>One-time amount</div>
                              <input
                                inputMode="decimal"
                                value={c.oneTimeAmount || ""}
                                onChange={(e) =>
                                  setCreditCards((prev) =>
                                    prev.map((x) =>
                                      x.id === c.id ? { ...x, oneTimeAmount: clampMoneyInput(e.target.value) } : x
                                    )
                                  )
                                }
                                placeholder="0.00"
                              />
                            </label>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            <Section title="Roth IRA (simple)">
              <label style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 10 }}>
                <input
                  type="checkbox"
                  checked={!!roth.enabled}
                  onChange={(e) => setRoth((p) => ({ ...p, enabled: e.target.checked }))}
                />
                <div>
                  <div style={{ fontWeight: 900 }}>Enable Roth IRA</div>
                  <div style={{ fontSize: 12, color: "#666" }}>
                    Roth only shows on Month tab when it has a value for that month.
                  </div>
                </div>
              </label>

              {!roth.enabled ? null : (
                <>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
                    {[
                      { key: "one-time", label: "One-time entries" },
                      { key: "monthly", label: "Fixed monthly amount" },
                      { key: "per-paycheck", label: "Auto per paycheck" },
                    ].map((opt) => (
                      <button
                        key={opt.key}
                        onClick={() => setRoth((p) => ({ ...p, mode: opt.key }))}
                        style={{
                          padding: "8px 10px",
                          borderRadius: 999,
                          border: "1px solid #ddd",
                          background: roth.mode === opt.key ? "#111" : "#fff",
                          color: roth.mode === opt.key ? "#fff" : "#111",
                          fontWeight: 800,
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {roth.mode === "monthly" ? (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
                      <label>
                        <div style={{ fontSize: 12, color: "#666" }}>My monthly Roth amount</div>
                        <input
                          inputMode="decimal"
                          placeholder="0.00"
                          value={roth.monthlyMe}
                          onChange={(e) => setRoth((p) => ({ ...p, monthlyMe: clampMoneyInput(e.target.value) }))}
                        />
                      </label>
                      <label>
                        <div style={{ fontSize: 12, color: "#666" }}>Spouse monthly Roth amount</div>
                        <input
                          disabled={!spouseEnabled}
                          inputMode="decimal"
                          placeholder="0.00"
                          value={roth.monthlySpouse}
                          onChange={(e) => setRoth((p) => ({ ...p, monthlySpouse: clampMoneyInput(e.target.value) }))}
                          style={{ opacity: spouseEnabled ? 1 : 0.5 }}
                        />
                      </label>
                    </div>
                  ) : null}

                  {roth.mode === "per-paycheck" ? (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
                      <label>
                        <div style={{ fontSize: 12, color: "#666" }}>My Roth per paycheck</div>
                        <input
                          inputMode="decimal"
                          placeholder="0.00"
                          value={roth.perPayMe}
                          onChange={(e) => setRoth((p) => ({ ...p, perPayMe: clampMoneyInput(e.target.value) }))}
                        />
                      </label>
                      <label>
                        <div style={{ fontSize: 12, color: "#666" }}>Spouse Roth per paycheck</div>
                        <input
                          disabled={!spouseEnabled}
                          inputMode="decimal"
                          placeholder="0.00"
                          value={roth.perPaySpouse}
                          onChange={(e) => setRoth((p) => ({ ...p, perPaySpouse: clampMoneyInput(e.target.value) }))}
                          style={{ opacity: spouseEnabled ? 1 : 0.5 }}
                        />
                      </label>
                    </div>
                  ) : null}

                  {roth.mode === "one-time" ? (
                    <>
                      <div style={{ fontSize: 12, color: "#666", marginBottom: 10 }}>
                        Add as many Roth payments as you want for <b>{activeMonth}</b> (date must be in this month).
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                        <label>
                          <div style={{ fontSize: 12, color: "#666" }}>Who</div>
                          <select value={rothEntryForm.who} onChange={(e) => setRothEntryForm((p) => ({ ...p, who: e.target.value }))}>
                            <option value="me">Me</option>
                            <option value="spouse" disabled={!spouseEnabled}>Spouse</option>
                          </select>
                        </label>
                        <label>
                          <div style={{ fontSize: 12, color: "#666" }}>Date (must be in {activeMonth})</div>
                          <input type="date" value={rothEntryForm.date} onChange={(e) => setRothEntryForm((p) => ({ ...p, date: e.target.value }))} />
                        </label>
                        <label>
                          <div style={{ fontSize: 12, color: "#666" }}>Amount</div>
                          <input inputMode="decimal" placeholder="0.00" value={rothEntryForm.amount} onChange={(e) => setRothEntryForm((p) => ({ ...p, amount: clampMoneyInput(e.target.value) }))} />
                        </label>
                        <label>
                          <div style={{ fontSize: 12, color: "#666" }}>Note (optional)</div>
                          <input value={rothEntryForm.note} onChange={(e) => setRothEntryForm((p) => ({ ...p, note: e.target.value }))} />
                        </label>
                        <div style={{ display: "flex", alignItems: "flex-end" }}>
                          <button
                            onClick={addRothOneTimeEntry}
                            disabled={!rothEntryForm.amount || !rothEntryForm.date || !String(rothEntryForm.date).startsWith(activeMonth)}
                          >
                            Add
                          </button>
                        </div>
                      </div>

                      {rothEntriesThisMonth.length > 0 ? (
                        <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                          {rothEntriesThisMonth.map((x) => (
                            <Row
                              key={x.id}
                              left={
                                <div>
                                  <div style={{ fontWeight: 900 }}>
                                    {x.who === "spouse" ? "Spouse" : "Me"} • {x.date}
                                  </div>
                                  <div style={{ fontSize: 12, color: "#666" }}>{x.note || "—"}</div>
                                </div>
                              }
                              right={
                                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                  <span>{money(Number(x.amount) || 0)}</span>
                                  <button onClick={() => deleteRothOneTimeEntry(x.id)} style={{ color: "crimson" }}>
                                    Delete
                                  </button>
                                </div>
                              }
                            />
                          ))}
                        </div>
                      ) : (
                        <div style={{ marginTop: 10, color: "#666" }}>No one-time Roth entries for this month yet.</div>
                      )}
                    </>
                  ) : null}
                </>
              )}
            </Section>

            <Section title="Add a recurring bill">
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
                <label>
                  <div style={{ fontSize: 12, color: "#666" }}>Name</div>
                  <input value={expForm.name} onChange={(e) => setExpForm((p) => ({ ...p, name: e.target.value }))} placeholder="Netflix, Rent..." />
                </label>
                <label>
                  <div style={{ fontSize: 12, color: "#666" }}>Amount</div>
                  <input inputMode="decimal" value={expForm.amount} onChange={(e) => setExpForm((p) => ({ ...p, amount: clampMoneyInput(e.target.value) }))} placeholder="0.00" />
                </label>

                <label>
                  <div style={{ fontSize: 12, color: "#666" }}>Category</div>
                  <select value={expForm.category} onChange={(e) => setExpForm((p) => ({ ...p, category: e.target.value }))}>
                    {allCats.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                    <option value="__new__">+ New category...</option>
                  </select>
                </label>

                {expForm.category === "__new__" ? (
                  <label>
                    <div style={{ fontSize: 12, color: "#666" }}>New category name</div>
                    <input value={expForm.newCategory} onChange={(e) => setExpForm((p) => ({ ...p, newCategory: e.target.value }))} placeholder="e.g. Insurance" />
                  </label>
                ) : null}

                <label>
                  <div style={{ fontSize: 12, color: "#666" }}>Frequency</div>
                  <select value={expForm.frequency} onChange={(e) => setExpForm((p) => ({ ...p, frequency: e.target.value }))}>
                    <option value="monthly">Monthly</option>
                    <option value="annual">Annual</option>
                  </select>
                </label>

                <label>
                  <div style={{ fontSize: 12, color: "#666" }}>Due day</div>
                  <input inputMode="numeric" value={expForm.dueDay} onChange={(e) => setExpForm((p) => ({ ...p, dueDay: e.target.value.replace(/[^0-9]/g, "").slice(0, 2) }))} placeholder="1–31" />
                </label>

                {expForm.frequency === "annual" ? (
                  <label>
                    <div style={{ fontSize: 12, color: "#666" }}>Due month</div>
                    <select value={expForm.dueMonth} onChange={(e) => setExpForm((p) => ({ ...p, dueMonth: e.target.value }))}>
                      <option value="">Select</option>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                ) : null}

                <div style={{ display: "flex", alignItems: "flex-end" }}>
                  <button
                    onClick={addExpense}
                    disabled={
                      !expForm.name ||
                      !expForm.amount ||
                      !expForm.dueDay ||
                      (expForm.frequency === "annual" && !expForm.dueMonth) ||
                      (expForm.category === "__new__" && !expForm.newCategory.trim())
                    }
                  >
                    Add
                  </button>
                </div>
              </div>
            </Section>

            <Section title="All bills (edit anytime)">
              {expenses.length === 0 ? (
                <div style={{ color: "#666" }}>No bills yet.</div>
              ) : (
                <div style={{ display: "grid", gap: 8 }}>
                  {expenses
                    .slice()
                    .sort((a, b) => String(a.category || "").localeCompare(String(b.category || "")) || String(a.name).localeCompare(String(b.name)))
                    .map((e) => {
                      const isEditing = editingExpId === e.id;
                      return (
                        <div key={e.id} style={{ border: "1px solid #eee", borderRadius: 14, padding: 12 }}>
                          {!isEditing ? (
                            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                              <div>
                                <div style={{ fontWeight: 900 }}>{e.name}</div>
                                <div style={{ fontSize: 12, color: "#666" }}>
                                  {e.category || "Other"} • {e.frequency} • due {ordinal(e.dueDay)}
                                  {e.frequency === "annual" ? ` (month ${e.dueMonth})` : ""}
                                </div>
                              </div>
                              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                <div style={{ fontWeight: 900 }}>{money(Number(e.amount) || 0)}</div>
                                <button onClick={() => startEditExpense(e)}>Edit</button>
                                <button onClick={() => deleteExpense(e.id)} style={{ color: "crimson" }}>Delete</button>
                              </div>
                            </div>
                          ) : (
                            <div style={{ display: "grid", gap: 10 }}>
                              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
                                <label>
                                  <div style={{ fontSize: 12, color: "#666" }}>Name</div>
                                  <input value={editExpDraft.name} onChange={(ev) => setEditExpDraft((p) => ({ ...p, name: ev.target.value }))} />
                                </label>
                                <label>
                                  <div style={{ fontSize: 12, color: "#666" }}>Amount</div>
                                  <input inputMode="decimal" value={editExpDraft.amount} onChange={(ev) => setEditExpDraft((p) => ({ ...p, amount: clampMoneyInput(ev.target.value) }))} />
                                </label>
                                <label>
                                  <div style={{ fontSize: 12, color: "#666" }}>Category</div>
                                  <select value={editExpDraft.category} onChange={(ev) => setEditExpDraft((p) => ({ ...p, category: ev.target.value }))}>
                                    {allCats.map((c) => (
                                      <option key={c} value={c}>{c}</option>
                                    ))}
                                  </select>
                                </label>
                                <label>
                                  <div style={{ fontSize: 12, color: "#666" }}>Frequency</div>
                                  <select value={editExpDraft.frequency} onChange={(ev) => setEditExpDraft((p) => ({ ...p, frequency: ev.target.value }))}>
                                    <option value="monthly">Monthly</option>
                                    <option value="annual">Annual</option>
                                  </select>
                                </label>
                                <label>
                                  <div style={{ fontSize: 12, color: "#666" }}>Due day</div>
                                  <input inputMode="numeric" value={editExpDraft.dueDay} onChange={(ev) => setEditExpDraft((p) => ({ ...p, dueDay: ev.target.value.replace(/[^0-9]/g, "").slice(0, 2) }))} />
                                </label>
                                {editExpDraft.frequency === "annual" ? (
                                  <label>
                                    <div style={{ fontSize: 12, color: "#666" }}>Due month</div>
                                    <select value={editExpDraft.dueMonth} onChange={(ev) => setEditExpDraft((p) => ({ ...p, dueMonth: ev.target.value }))}>
                                      <option value="">Select</option>
                                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                                        <option key={m} value={m}>{m}</option>
                                      ))}
                                    </select>
                                  </label>
                                ) : null}
                              </div>
                              <div style={{ display: "flex", gap: 8 }}>
                                <button onClick={saveEditExpense}>Save</button>
                                <button onClick={cancelEditExpense}>Cancel</button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </Section>
          </>
        ) : null}

        <div style={{ marginTop: 14, fontSize: 12, color: "#666" }}>
          Tip: On iPhone, open the “preview” URL in Safari and add that to Home Screen for best persistence.
        </div>
      </div>
    </div>
  );
}