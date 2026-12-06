import { describe, expect, it } from "vitest";
import {
	groupSortKey,
} from "./useCommandRegistry";

describe("groupSortKey", () => {
	it("returns correct order for groups", () => {
		expect(groupSortKey("Navigation")).toBeLessThan(groupSortKey("Document"));
		expect(groupSortKey("Document")).toBeLessThan(groupSortKey("Git"));
		expect(groupSortKey("Git")).toBeLessThan(groupSortKey("View"));
	});
});
