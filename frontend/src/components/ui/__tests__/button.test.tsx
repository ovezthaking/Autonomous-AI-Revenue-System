import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button, buttonVariants } from "@/components/ui/button";

describe("Button", () => {
  it("renders with default variant and size and handles clicks", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(<Button onClick={onClick}>Click me</Button>);

    const btn = screen.getByRole("button", { name: "Click me" });
    expect(btn).toHaveAttribute("data-slot", "button");
    expect(btn.className).toContain("bg-primary");
    expect(btn.className).toContain("h-8");

    await user.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["outline", "sm", "border-border", "h-7"],
    ["secondary", "xs", "bg-secondary", "h-6"],
    ["ghost", "lg", "hover:bg-muted", "h-9"],
    ["destructive", "icon", "text-destructive", "size-8"],
    ["link", "icon-xs", "underline-offset-4", "size-6"],
    ["default", "icon-sm", "bg-primary", "size-7"],
    ["default", "icon-lg", "bg-primary", "size-9"],
  ] as const)(
    "applies classes for variant=%s and size=%s",
    (variant, size, expectedVariantClass, expectedSizeClass) => {
      const classes = buttonVariants({
        variant,
        size,
        className: "custom-cls",
      });
      expect(classes).toContain(expectedVariantClass);
      expect(classes).toContain(expectedSizeClass);
      expect(classes).toContain("custom-cls");
    },
  );

  it("does not fire onClick when disabled", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <Button variant="destructive" size="sm" disabled onClick={onClick}>
        Delete
      </Button>,
    );

    const btn = screen.getByRole("button", { name: "Delete" });
    expect(btn).toBeDisabled();
    await user.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });
});
