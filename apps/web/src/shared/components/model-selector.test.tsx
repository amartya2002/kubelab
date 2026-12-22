// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ModelSelector, type ModelProviderEntry } from "./model-selector";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const providers: ModelProviderEntry[] = [
  {
    id: "openai",
    name: "OpenAI",
    models: Array.from({ length: 12 }, (_, index) => ({ id: `model-${index}`, name: `Model ${index}`, description: "General purpose model" })),
    efforts: ["low", "medium", "high"],
  },
  { id: "anthropic", name: "Anthropic", models: [{ id: "sonnet", name: "Sonnet" }], efforts: [] },
];

describe("ModelSelector", () => {
  it("keeps the model list scrollable and panel bounded to the viewport", () => {
    render(<ModelSelector value={{ provider: "openai", model: "model-0", effort: "" }} providers={providers} onChange={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "Choose AI provider, model and reasoning effort" }));

    expect(screen.getByRole("listbox").className).toContain("overflow-y-auto");
    expect(screen.getByRole("listbox").className).toContain("flex-1");
    expect(screen.getByRole("listbox").parentElement?.className).toContain("min-h-0");
    expect(document.querySelector("[data-slot='popover-content']")?.className).toContain("max-h-[calc(100dvh-1rem)]");
    expect(document.querySelector("[data-slot='popover-content']")?.className).toContain("h-[min(620px,calc(100dvh-1rem))]");
  });

  it("filters models and saves model and effort selections", () => {
    const changes: string[] = [];
    render(<ModelSelector value={{ provider: "openai", model: "model-0", effort: "" }} providers={providers} onChange={(next) => changes.push(`${next.model}:${next.effort}`)} />);
    fireEvent.click(screen.getByRole("button", { name: "Choose AI provider, model and reasoning effort" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Search models" }), { target: { value: "Model 11" } });
    expect(screen.getByRole("option", { name: /Model 11/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("option", { name: /Model 11/ }));
    expect(changes.at(-1)).toBe("model-11:");
    expect(JSON.parse(window.localStorage.getItem("relay.ai-selection") ?? "{}")).toMatchObject({ provider: "openai", model: "model-11" });
  });
});
