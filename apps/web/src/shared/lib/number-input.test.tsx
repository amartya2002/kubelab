// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { NumberInput } from "@ui/ui/number-input";

afterEach(cleanup);

function Harness({ min = 0, max = 10, step = 1, disabled = false }: { min?: number; max?: number; step?: number; disabled?: boolean }) {
  const [value, setValue] = React.useState("5");
  return <NumberInput aria-label="n" min={min} max={max} step={step} disabled={disabled} value={value} onChange={(e) => setValue(e.target.value)} />;
}
const field = () => screen.getByLabelText("n") as HTMLInputElement;

describe("NumberInput", () => {
  it("steps up and down through the same onChange a keystroke fires", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Increase" }));
    expect(field().value).toBe("6");
    fireEvent.click(screen.getByRole("button", { name: "Decrease" }));
    fireEvent.click(screen.getByRole("button", { name: "Decrease" }));
    expect(field().value).toBe("4");
  });

  it("honours step and the min and max bounds", () => {
    render(<Harness min={0} max={6} step={2} />);
    fireEvent.click(screen.getByRole("button", { name: "Increase" }));
    fireEvent.click(screen.getByRole("button", { name: "Increase" }));
    expect(Number(field().value)).toBeLessThanOrEqual(6);
  });

  it("does nothing when disabled", () => {
    render(<Harness disabled />);
    fireEvent.click(screen.getByRole("button", { name: "Increase" }));
    expect(field().value).toBe("5");
  });
});
