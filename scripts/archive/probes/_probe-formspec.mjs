// src/dataModel.ts
function leadingEnd(lines) {
  let i = 0;
  const skipBlankAndComments = () => {
    while (i < lines.length && (lines[i].trim() === "" || lines[i].trim().startsWith("%%"))) i += 1;
  };
  skipBlankAndComments();
  if (i < lines.length && lines[i].trim() === "---") {
    let close = i + 1;
    while (close < lines.length && lines[close].trim() !== "---") close += 1;
    if (close < lines.length) {
      i = close + 1;
      skipBlankAndComments();
    }
  }
  return i;
}

// src/formSpec.ts
var NEWLINE = String.fromCharCode(10);
function splitLeading(source) {
  const lines = source.split(/\r?\n/);
  const end = leadingEnd(lines);
  return { leading: lines.slice(0, end), rest: lines.slice(end).join(NEWLINE) };
}
function withLeading(values, leading) {
  if (leading.length) values.leading = leading.join(NEWLINE);
}
function startWith(values, keyword) {
  const raw = values.leading;
  if (typeof raw !== "string" || raw === "") return [keyword];
  return [...raw.split(NEWLINE), keyword];
}
function textValue(values, key) {
  const raw = values[key];
  return typeof raw === "string" ? raw.trim() : "";
}
function rowsValue(values, key) {
  const raw = values[key];
  if (!Array.isArray(raw)) return [];
  return raw.map((row) => {
    const out = {};
    for (const [k, v] of Object.entries(row)) out[k] = String(v ?? "").trim();
    return out;
  }).filter((row) => Object.values(row).some((v) => v.length > 0));
}
function editableRows(values, key) {
  const raw = values[key];
  if (Array.isArray(raw)) return raw;
  const rows = [];
  values[key] = rows;
  return rows;
}
function quoteLabel(label) {
  const escaped = label.replace(/"/g, "#quot;").replace(/\r?\n/g, "<br/>");
  return `"${escaped}"`;
}
function isAscii(text) {
  return /^[\x20-\x7E]*$/.test(text);
}
function indent(level) {
  return "    ".repeat(level);
}
var TIMELINE_SPEC = {
  id: "timeline",
  kind: "timeline",
  title: "\u65F6\u95F4\u7EBF",
  description: "\u6309\u5E74\u4EFD/\u65F6\u95F4\u70B9\u7F57\u5217\u4E8B\u4EF6\uFF1B\u540C\u4E00\u8282\u53EF\u4EE5\u653E\u591A\u4E2A\u4E8B\u4EF6\u3002",
  fields: [
    { key: "title", type: "text", label: "\u6807\u9898", placeholder: "\u4EA7\u54C1\u53D1\u5C55\u5386\u7A0B" },
    {
      key: "rows",
      type: "rows",
      label: "\u4E8B\u4EF6",
      addLabel: "\u6DFB\u52A0\u4E8B\u4EF6",
      columns: [
        { key: "section", label: "\u5206\u7EC4", type: "text", placeholder: "\uFF08\u53EF\u7A7A\uFF09", width: "90px" },
        { key: "date", label: "\u65F6\u95F4", type: "text", placeholder: "2024 / \u7B2C\u4E00\u9636\u6BB5", width: "110px" },
        { key: "text", label: "\u4E8B\u4EF6", type: "text", placeholder: "\u53D1\u5E03 1.0" },
        { key: "extra", label: "\u8865\u5145", type: "text", placeholder: "\uFF08\u53EF\u7A7A\uFF09" }
      ],
      default: [
        { section: "", date: "2024", text: "\u7ACB\u9879", extra: "" },
        { section: "", date: "2025", text: "\u5185\u6D4B", extra: "" }
      ],
      emptyRow: { section: "", date: "", text: "", extra: "" }
    }
  ],
  parse(source) {
    const values = {};
    const rows = [];
    let section = "";
    const { leading, rest } = splitLeading(source);
    withLeading(values, leading);
    for (const raw of rest.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("%%") || /^timeline\b/i.test(line)) continue;
      const titleMatch = /^title\s+(.+)$/i.exec(line);
      if (titleMatch) {
        values.title = titleMatch[1].trim();
        continue;
      }
      const sectionMatch = /^section\s+(.+)$/i.exec(line);
      if (sectionMatch) {
        section = sectionMatch[1].trim();
        continue;
      }
      if (line.startsWith(":") && rows.length) {
        const last = rows[rows.length - 1];
        const more = line.slice(1).split(":").map((p) => p.trim()).filter(Boolean);
        last.extra = [last.extra, ...more].filter(Boolean).join(" : ");
        continue;
      }
      const parts = line.split(":").map((p) => p.trim());
      if (parts.length >= 2 && parts[0]) {
        rows.push({ section, date: parts[0], text: parts[1] ?? "", extra: parts.slice(2).filter(Boolean).join(" : ") });
      } else if (parts[0]) {
        rows.push({ section, date: parts[0], text: "", extra: "" });
      }
    }
    values.rows = rows;
    return values;
  },
  generate(values) {
    const lines = startWith(values, "timeline");
    const title = textValue(values, "title");
    if (title) lines.push(`    title ${title}`);
    const fallback = textValue(values, "section");
    let current = "";
    for (const row of rowsValue(values, "rows")) {
      if (!row.date) continue;
      const section = (row.section ?? "").trim() || fallback;
      if (section && section !== current) {
        lines.push(`    section ${section}`);
        current = section;
      }
      const parts = [row.date, row.text || "\u4E8B\u4EF6"];
      if (row.extra) parts.push(row.extra);
      lines.push(`${section ? "        " : "    "}${parts.join(" : ")}`);
    }
    return lines.join(NEWLINE);
  }
};
var KANBAN_SPEC = {
  id: "kanban",
  kind: "kanban",
  title: "\u770B\u677F",
  description: "\u5217 + \u5361\u7247\uFF1B\u6BCF\u884C\u4E00\u5F20\u5361\u7247\uFF0C\u7528\u300C\u5217\u540D\u300D\u5F52\u7EC4\u3002",
  fields: [
    { key: "title", type: "text", label: "\u6807\u9898\uFF08\u53EF\u9009\uFF0C\u4F5C\u4E3A\u6CE8\u91CA\uFF09", placeholder: "\u53D1\u5E03\u6D41\u7A0B" },
    {
      key: "rows",
      type: "rows",
      label: "\u5361\u7247",
      addLabel: "\u6DFB\u52A0\u5361\u7247",
      columns: [
        { key: "column", label: "\u5217", type: "text", placeholder: "\u5F85\u529E", width: "140px" },
        { key: "card", label: "\u5361\u7247", type: "text", placeholder: "\u5199\u6587\u6863" }
      ],
      default: [
        { column: "\u5F85\u529E", card: "\u9700\u6C42\u68B3\u7406" },
        { column: "\u8FDB\u884C\u4E2D", card: "\u5199\u4EE3\u7801" },
        { column: "\u5DF2\u5B8C\u6210", card: "\u7ACB\u9879" }
      ],
      emptyRow: { column: "", card: "" }
    }
  ],
  parse(source) {
    const values = {};
    const rows = [];
    let column = "";
    let columnIndent = null;
    const { leading, rest } = splitLeading(source);
    withLeading(values, leading);
    for (const raw of rest.split(/\r?\n/)) {
      const line = raw.replace(/\s+$/, "");
      const trimmed = line.trim();
      if (!trimmed || /^kanban\b/i.test(trimmed)) continue;
      if (/^%%/.test(trimmed)) {
        if (!/^%%\s*fixture:/i.test(trimmed) && columnIndent === null) values.title = trimmed.replace(/^%%\s*/, "");
        continue;
      }
      const indent2 = line.length - line.trimStart().length;
      const bracket = /^[^\s[\]]+\[(.*)\]$/.exec(trimmed);
      if (columnIndent === null || indent2 <= columnIndent) {
        if (!bracket) continue;
        column = bracket[1].trim();
        columnIndent = indent2;
        continue;
      }
      rows.push({ column: column || "\u5F85\u529E", card: (bracket ? bracket[1] : trimmed).trim() });
    }
    values.rows = rows;
    return values;
  },
  generate(values) {
    const lines = startWith(values, "kanban");
    const title = textValue(values, "title");
    if (title) lines.push(`    %% ${title}`);
    const order = [];
    const grouped = /* @__PURE__ */ new Map();
    for (const row of rowsValue(values, "rows")) {
      if (!row.card) continue;
      const column = row.column || "\u5F85\u529E";
      if (!grouped.has(column)) {
        grouped.set(column, []);
        order.push(column);
      }
      grouped.get(column)?.push(row.card);
    }
    order.forEach((column, index) => {
      lines.push(`    col${index + 1}[${column}]`);
      (grouped.get(column) ?? []).forEach((card, cardIndex) => {
        lines.push(`        card${index + 1}_${cardIndex + 1}[${card}]`);
      });
    });
    return lines.join(NEWLINE);
  }
};
var QUADRANT_SPEC = {
  id: "quadrant",
  kind: "quadrantchart",
  title: "\u56DB\u8C61\u9650",
  description: "\u4E24\u4E2A\u8F74 + \u82E5\u5E72\u70B9\uFF1B\u5750\u6807\u8303\u56F4 0\u20131\u3002",
  fields: [
    { key: "title", type: "text", label: "\u6807\u9898", placeholder: "\u9700\u6C42\u4F18\u5148\u7EA7" },
    { key: "xLow", type: "text", label: "X \u8F74\u5DE6\u7AEF", placeholder: "\u4F4E\u6210\u672C" },
    { key: "xHigh", type: "text", label: "X \u8F74\u53F3\u7AEF", placeholder: "\u9AD8\u6210\u672C" },
    { key: "yLow", type: "text", label: "Y \u8F74\u4E0B\u7AEF", placeholder: "\u4F4E\u4EF7\u503C" },
    { key: "yHigh", type: "text", label: "Y \u8F74\u4E0A\u7AEF", placeholder: "\u9AD8\u4EF7\u503C" },
    { key: "q1", type: "text", label: "\u8C61\u9650 1", placeholder: "\u5148\u505A" },
    { key: "q2", type: "text", label: "\u8C61\u9650 2", placeholder: "\u8BA1\u5212" },
    { key: "q3", type: "text", label: "\u8C61\u9650 3", placeholder: "\u53EF\u9009" },
    { key: "q4", type: "text", label: "\u8C61\u9650 4", placeholder: "\u653E\u5F03" },
    {
      key: "rows",
      type: "rows",
      label: "\u70B9",
      addLabel: "\u6DFB\u52A0\u70B9",
      columns: [
        { key: "label", label: "\u540D\u79F0", type: "text", placeholder: "\u79BB\u7EBF\u5BFC\u51FA" },
        { key: "x", label: "X\uFF080\u20131\uFF09", type: "number", placeholder: "0.3" },
        { key: "y", label: "Y\uFF080\u20131\uFF09", type: "number", placeholder: "0.8" }
      ],
      default: [
        { label: "\u79BB\u7EBF\u5BFC\u51FA", x: "0.2", y: "0.85" },
        { label: "\u4E91\u7AEF\u540C\u6B65", x: "0.7", y: "0.6" }
      ],
      emptyRow: { label: "", x: "", y: "" }
    }
  ],
  parse(source) {
    const values = {};
    const rows = [];
    const { leading, rest } = splitLeading(source);
    withLeading(values, leading);
    for (const raw of rest.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || /^quadrantChart\b/i.test(line)) continue;
      let m = /^title\s+(.+)$/i.exec(line);
      if (m) {
        values.title = m[1];
        continue;
      }
      m = /^x-axis\s+(.+?)\s*-->\s*(.+)$/i.exec(line);
      if (m) {
        values.xLow = m[1];
        values.xHigh = m[2];
        continue;
      }
      m = /^y-axis\s+(.+?)\s*-->\s*(.+)$/i.exec(line);
      if (m) {
        values.yLow = m[1];
        values.yHigh = m[2];
        continue;
      }
      m = /^quadrant-([1-4])\s+(.+)$/i.exec(line);
      if (m) {
        values[`q${m[1]}`] = m[2];
        continue;
      }
      m = /^(.+?)\s*:\s*\[\s*([\d.]+)\s*,\s*([\d.]+)\s*\]$/.exec(line);
      if (m) rows.push({ label: m[1].trim(), x: m[2], y: m[3] });
    }
    values.rows = rows;
    return values;
  },
  generate(values) {
    const lines = startWith(values, "quadrantChart");
    const title = textValue(values, "title");
    if (title) lines.push(`    title ${title}`);
    lines.push(`    x-axis ${textValue(values, "xLow") || "\u4F4E"} --> ${textValue(values, "xHigh") || "\u9AD8"}`);
    lines.push(`    y-axis ${textValue(values, "yLow") || "\u4F4E"} --> ${textValue(values, "yHigh") || "\u9AD8"}`);
    const quadrants = [
      textValue(values, "q1") || "\u8C61\u9650 1",
      textValue(values, "q2") || "\u8C61\u9650 2",
      textValue(values, "q3") || "\u8C61\u9650 3",
      textValue(values, "q4") || "\u8C61\u9650 4"
    ];
    quadrants.forEach((name, index) => lines.push(`    quadrant-${index + 1} ${name}`));
    for (const row of rowsValue(values, "rows")) {
      if (!row.label) continue;
      const x = clamp01(row.x);
      const y = clamp01(row.y);
      lines.push(`    ${row.label}: [${x}, ${y}]`);
    }
    return lines.join(NEWLINE);
  }
};
function clamp01(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return "0.5";
  return String(Math.min(1, Math.max(0, Number(n.toFixed(2)))));
}
var FORM_SPECS = [TIMELINE_SPEC, KANBAN_SPEC, QUADRANT_SPEC];
function specForKind(kind) {
  return FORM_SPECS.find((spec) => spec.kind === kind) ?? null;
}
export {
  FORM_SPECS,
  KANBAN_SPEC,
  QUADRANT_SPEC,
  TIMELINE_SPEC,
  editableRows,
  indent,
  isAscii,
  quoteLabel,
  rowsValue,
  specForKind,
  textValue
};
