// @vitest-environment jsdom
import { parse, render } from "pele";
import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
	Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null, configurable: true });
});

const charts: Record<string, string> = {
	quadrantChart: `quadrantChart
    title Priority
    x-axis Low --> High
    y-axis Low --> High
    quadrant-1 High
    quadrant-2 Plan
    quadrant-3 Optional
    quadrant-4 Drop
    Offline: [0.2, 0.85]
    Sync: [0.7, 0.6]`,
	"wardley-beta": `wardley-beta
component User [0.95, 0.4]
component Service [0.5, 0.6]
User -> Service`,
	pie: `pie
    "Alpha": 2
    "Beta": 3`,
	gantt: `gantt
    title Release
    dateFormat YYYY-MM-DD
    section Plan
    Design :a1, 2026-01-01, 3d
    Build :a2, after a1, 4d`,
	timeline: `timeline
    title Delivery
    section 2026
    Q1 : Plan
    Q2 : Ship`,
	journey: `journey
    title Onboarding
    section Start
    Sign up: 4: User
    Explore: 5: User`,
	xychart: `xychart
    title "Monthly Output"
    x-axis [Jan, Feb, Mar]
    y-axis "Output" 0 --> 100
    bar [12, 45, 78]`,
	mindmap: `mindmap
  Project
    Plan
    Ship`,
	"swimlane-beta": `swimlane-beta LR
    subgraph Customer
        request["Request"]
    end
    subgraph Support
        triage["Triage"]
    end
    request --> triage`,
	"stateDiagram-v2": `stateDiagram-v2
    [*] --> Draft
    Draft --> Review
    Review --> [*]`,
	"treeView-beta": `treeView-beta
src/
├── main.ts
└── model.ts`,
	sequenceDiagram: `sequenceDiagram
    participant A as Client
    participant B as Server
    A->>B: Request
    B-->>A: Response`,
};

describe("Pele SVG contract for supported probe chart kinds", () => {
	it("parses and renders the 12 host-probe fixtures to Pele SVG with a viewBox", () => {
		for (const [kind, source] of Object.entries(charts)) {
			const parsed = parse(source);
			expect(parsed.type, kind).toBeTruthy();
			expect(Object.keys(parsed).length, kind).toBeGreaterThan(0);

			const output = render(source);
			const svg = new DOMParser().parseFromString(output.svg, "image/svg+xml").documentElement;
			expect(svg.localName, kind).toBe("svg");
			expect(svg.getAttribute("class"), kind).toContain("pele");
			expect(svg.getAttribute("viewBox"), kind).toMatch(/^-?[\d.]+\s+-?[\d.]+\s+[\d.]+\s+[\d.]+$/);
		}
	});

	it.each(["quadrantChart", "wardley-beta", "gantt", "xychart"])("exposes geometry candidates for %s", (kind) => {
		const svg = new DOMParser().parseFromString(render(charts[kind]!).svg, "image/svg+xml").documentElement;
		const rects = svg.querySelectorAll("rect");
		const lines = svg.querySelectorAll("line, path");
		expect(rects.length + lines.length, kind).toBeGreaterThan(0);
	});
});
