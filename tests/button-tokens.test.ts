import assert from "node:assert/strict";
import test from "node:test";
import {
  getButtonPalette,
  getButtonSize,
} from "../theme/buttonTokens.ts";

const theme = {
  primaryContainer: "primary",
  onPrimaryContainer: "on-primary",
  secondaryContainer: "secondary",
  onSecondaryContainer: "on-secondary",
  tertiaryContainer: "tertiary",
  onTertiaryContainer: "on-tertiary",
  errorContainer: "error",
  onErrorContainer: "on-error",
  surface: "surface",
  onSurface: "on-surface",
  surfaceVariant: "surface-variant",
  onSurfaceVariant: "on-surface-variant",
  outline: "outline",
  outlineVariant: "outline-variant",
};

test("button palettes use matching semantic foregrounds and a visible subtle press surface", () => {
  assert.equal(
    getButtonPalette(theme, "tertiary").foregroundColor,
    theme.onTertiaryContainer,
  );
  const subtle = getButtonPalette(theme, "subtle");
  assert.equal(subtle.backgroundColor, "transparent");
  assert.equal(subtle.pressedBackgroundColor, theme.surfaceVariant);
  assert.equal(subtle.hasBorder, false);
});

test("selected button palettes expose selection without losing variant colors", () => {
  const selected = getButtonPalette(theme, "secondary", true);
  assert.equal(selected.backgroundColor, theme.secondaryContainer);
  assert.equal(selected.foregroundColor, theme.onSecondaryContainer);
  assert.equal(selected.borderColor, theme.outline);
  assert.equal(selected.hasBorder, true);
});

test("all shared button sizes meet the minimum touch target and scale in order", () => {
  const heights = [
    getButtonSize("small").minHeight,
    getButtonSize("medium").minHeight,
    getButtonSize("large").minHeight,
  ];

  assert.ok(heights.every((height) => height >= 44));
  assert.ok(heights[0] <= heights[1] && heights[1] <= heights[2]);
});
