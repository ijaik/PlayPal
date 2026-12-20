import { describe, expect, test } from "bun:test";
import {
  getActiveDebouncedQuery,
  shouldResetSubmittedSearch,
} from "./search-state";
describe("search-state helpers", () => {
  test("resets submitted search when editing past the submitted query or clearing", () => {
    expect(shouldResetSubmittedSearch("kesariya l", "kesariya")).toBe(true);
    expect(shouldResetSubmittedSearch("", "kesariya")).toBe(true);
    expect(shouldResetSubmittedSearch("   ", "kesariya")).toBe(true);
  });
  test("preserves submitted search on trailing whitespace or when none is submitted", () => {
    expect(shouldResetSubmittedSearch("kesariya  ", "kesariya")).toBe(false);
    expect(shouldResetSubmittedSearch("kesariya", "")).toBe(false);
  });
  test("exposes debounced query only while actively editing a non-submitted term", () => {
    expect(getActiveDebouncedQuery("kesariya l", "kesariya", "kesariya l")).toBe(
      "kesariya l",
    );
    expect(getActiveDebouncedQuery("kesariya  ", "kesariya", "kesariya")).toBe("");
    expect(getActiveDebouncedQuery("", "kesariya", "kesariya")).toBe("");
  });
});
