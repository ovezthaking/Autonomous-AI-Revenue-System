import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ShopBlockedSection } from "@/components/shop/shop-blocked-section";
import { ShopIdeasSection } from "@/components/shop/shop-ideas-section";
import { ShopListingsSection } from "@/components/shop/shop-listings-section";
import { ShopOrdersSection } from "@/components/shop/shop-orders-section";
import type { Order, ProductIdea, ProductListing } from "@/lib/api";

const makeIdea = (overrides: Partial<ProductIdea> = {}): ProductIdea => ({
  id: "idea-1",
  term: "habit tracker printable",
  title: "Habit Tracker Printable",
  kind: "printable",
  score: 0.875,
  score_breakdown: { demand: 0.5 },
  status: "proposed",
  blocked_reason: null,
  source_task_id: null,
  created_at: "2026-11-10T00:00:00Z",
  updated_at: "2026-11-10T00:00:00Z",
  ...overrides,
});

describe("Shop sections", () => {
  describe("ShopBlockedSection", () => {
    it("renders empty state and blocked ideas with explicit and fallback reason", () => {
      const { rerender } = render(<ShopBlockedSection blocked={[]} />);
      expect(screen.getByText("Brak zablokowanych fraz.")).toBeInTheDocument();

      rerender(
        <ShopBlockedSection
          blocked={[
            makeIdea({
              id: "b-1",
              term: "disney planner",
              blocked_reason: "denylist",
            }),
            makeIdea({
              id: "b-2",
              term: "unknown brand",
              blocked_reason: null,
            }),
          ]}
        />,
      );

      expect(screen.getByText("disney planner")).toBeInTheDocument();
      expect(screen.getByText("Powód: denylist")).toBeInTheDocument();
      expect(screen.getByText("Powód: blocked")).toBeInTheDocument();
    });
  });

  describe("ShopIdeasSection", () => {
    it("renders empty state, idea details, busy state, and decision actions", async () => {
      const user = userEvent.setup();
      const onDecideIdea = vi.fn();

      const { rerender } = render(
        <ShopIdeasSection
          ideas={[]}
          busyId={null}
          onDecideIdea={onDecideIdea}
        />,
      );
      expect(
        screen.getByText("Brak oczekujących pomysłów."),
      ).toBeInTheDocument();

      rerender(
        <ShopIdeasSection
          ideas={[
            makeIdea({ id: "i-1", title: "Weekly Planner", score: 0.85 }),
            makeIdea({ id: "i-2", title: "Busy Idea", score: 0.7 }),
          ]}
          busyId="i-2"
          onDecideIdea={onDecideIdea}
        />,
      );

      expect(screen.getByText("Weekly Planner")).toBeInTheDocument();
      expect(screen.getByText(/Score: 0.85/)).toBeInTheDocument();

      const approveBtns = screen.getAllByRole("button", { name: "Approve" });
      const rejectBtns = screen.getAllByRole("button", { name: "Reject" });
      expect(approveBtns[1]).toBeDisabled();
      expect(rejectBtns[1]).toBeDisabled();

      await user.click(approveBtns[0]);
      expect(onDecideIdea).toHaveBeenCalledWith("i-1", "approve");

      await user.click(rejectBtns[0]);
      expect(onDecideIdea).toHaveBeenCalledWith("i-1", "reject");
    });
  });

  describe("ShopListingsSection", () => {
    it("renders empty state, draft actions, and hides actions on active listings", async () => {
      const user = userEvent.setup();
      const onDecideListing = vi.fn();

      const { rerender } = render(
        <ShopListingsSection
          listings={[]}
          busyId={null}
          onDecideListing={onDecideListing}
        />,
      );
      expect(screen.getByText("Brak produktów w sklepie.")).toBeInTheDocument();

      const listings: ProductListing[] = [
        {
          id: "lst-1",
          product_id: "p-1",
          platform: "shopify",
          handle: "rs-planner-1",
          external_id: "gid://shopify/Product/1",
          external_variant_id: "gid://shopify/ProductVariant/1",
          status: "draft",
          last_synced_at: null,
          error: null,
          created_at: "2026-11-10T00:00:00Z",
          updated_at: "2026-11-10T00:00:00Z",
        },
        {
          id: "lst-2",
          product_id: "p-2",
          platform: "shopify",
          handle: "rs-planner-2",
          external_id: null,
          external_variant_id: null,
          status: "active",
          last_synced_at: null,
          error: null,
          created_at: "2026-11-10T00:00:00Z",
          updated_at: "2026-11-10T00:00:00Z",
        },
      ];

      rerender(
        <ShopListingsSection
          listings={listings}
          busyId={null}
          onDecideListing={onDecideListing}
        />,
      );

      expect(
        screen.getByText(/GID: gid:\/\/shopify\/Product\/1/),
      ).toBeInTheDocument();
      expect(screen.getByText(/GID: -/)).toBeInTheDocument();

      const approveBtns = screen.getAllByRole("button", { name: "Approve" });
      expect(approveBtns).toHaveLength(1);

      await user.click(approveBtns[0]);
      expect(onDecideListing).toHaveBeenCalledWith("lst-1", "approve");

      await user.click(screen.getByRole("button", { name: "Reject" }));
      expect(onDecideListing).toHaveBeenCalledWith("lst-1", "reject");
    });
  });

  describe("ShopOrdersSection", () => {
    it("renders empty state and orders with email and fallback text", () => {
      const { rerender } = render(<ShopOrdersSection orders={[]} />);
      expect(screen.getByText("Brak zamówień.")).toBeInTheDocument();

      const orders: Order[] = [
        {
          id: "so-1",
          product_id: "p-1",
          provider: "shopify",
          provider_session_id: "s-1",
          provider_payment_id: null,
          email: "client@shop.test",
          amount_cents: 900,
          currency: "USD",
          status: "fulfilled",
          consent_immediate_delivery: true,
          fulfilled_at: null,
          extras: null,
          created_at: "2026-11-10T00:00:00Z",
          updated_at: "2026-11-10T00:00:00Z",
        },
        {
          id: "so-2",
          product_id: "p-2",
          provider: "shopify",
          provider_session_id: "s-2",
          provider_payment_id: null,
          email: null,
          amount_cents: 1250,
          currency: "EUR",
          status: "pending",
          consent_immediate_delivery: true,
          fulfilled_at: null,
          extras: null,
          created_at: "2026-11-10T00:00:00Z",
          updated_at: "2026-11-10T00:00:00Z",
        },
      ];

      rerender(<ShopOrdersSection orders={orders} />);

      expect(
        screen.getByText("shopify · client@shop.test · 9.00 USD"),
      ).toBeInTheDocument();
      expect(
        screen.getByText("shopify · brak e-maila · 12.50 EUR"),
      ).toBeInTheDocument();
    });
  });
});
