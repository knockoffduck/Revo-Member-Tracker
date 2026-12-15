import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Chart from "../app/components/Chart";

const render = props => renderToStaticMarkup(createElement(Chart, props));
const sample = (time, count) => ({ created: `2026-12-15T${time}:00Z`, count });

test("initial HTML contains the activity curve and accessible readings, preserving gaps", () => {
    const html = render({ data: [
        sample("07:00", 19), sample("07:05", 0), sample("07:15", 22),
        sample("08:00", 43), sample("08:15", 12),
    ] });
    expect(html).toContain("data-activity-curve");
    expect(html).toContain('role="application"');
    expect(html).toContain("Gaps in today");
    expect(html).toContain("4 readings");
    expect(html).toContain("<td>0</td>");
    expect(html).not.toContain("<td>19</td>");
    expect(html).toContain("Peak 43 members");
    expect(html).not.toContain("NaN");
});

test("future activity contains only typical data, and empty dates have no plot", () => {
    const html = render({ data: [], live: false, trendData: [
        { time: "10:00", average: 12.5, sampleCount: 5 },
        { time: "10:15", average: 18, sampleCount: 6 },
    ] });
    expect(html).toContain("dashed line");
    expect(html).toContain("<path");
    expect(html).not.toContain("data-activity-curve");
    expect(html).not.toContain(">Now<");
    const empty = render({ data: [], emptyMessage: "No samples" });
    expect(empty).toContain("No samples");
    expect(empty).not.toContain("<svg");
});
