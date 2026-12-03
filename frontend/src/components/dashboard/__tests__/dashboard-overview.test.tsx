import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ActionTriggersBar } from "@/components/dashboard/action-triggers-bar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { DashboardTabs } from "@/components/dashboard/dashboard-tabs";
import { NeedsReviewSection } from "@/components/dashboard/needs-review-section";
import { OrdersSection } from "@/components/dashboard/orders-section";
import type { AgentTask, Order, Product, Publication } from "@/lib/api";

describe("Dashboard overview components", () => {
  describe("DashboardHeader", () => {
    it("renders navigation links and idle status when tasks are empty", () => {
      render(<DashboardHeader tasks={[]} />);

      expect(
        screen.getByRole("heading", { name: "HITL Revenue Swarm" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: /Shop & Trends/i }),
      ).toHaveAttribute("href", "/shop");
      expect(
        screen.getByRole("link", { name: /Public Store/i }),
      ).toHaveAttribute("href", "/store");
      expect(screen.getByText("idle")).toBeInTheDocument();
      expect(screen.queryByText(/Research errors:/i)).not.toBeInTheDocument();
    });

    it("renders task status and research errors when present", () => {
      const tasks: AgentTask[] = [
        {
          id: "t-1",
          type: "research_programs",
          status: "completed",
          output: {
            errors: [
              { url: "https://a.test", error: "403" },
              { url: "https://b.test", error: "timeout" },
            ],
          },
          error: null,
          created_at: "2026-11-10T00:00:00Z",
        },
      ];

      render(<DashboardHeader tasks={tasks} />);

      expect(screen.getByText("completed")).toBeInTheDocument();
      expect(
        screen.getByText(
          "Research errors: https://a.test (403); https://b.test (timeout)",
        ),
      ).toBeInTheDocument();
    });
  });

  describe("ActionTriggersBar", () => {
    it("triggers callbacks when idle and disables buttons when running", async () => {
      const user = userEvent.setup();
      const onRunResearch = vi.fn();
      const onRunContent = vi.fn();
      const onPublishDue = vi.fn();

      const { rerender } = render(
        <ActionTriggersBar
          runningResearch={false}
          runningContent={false}
          publishing={false}
          onRunResearch={onRunResearch}
          onRunContent={onRunContent}
          onPublishDue={onPublishDue}
        />,
      );

      await user.click(
        screen.getByRole("button", { name: "Run research (5)" }),
      );
      await user.click(screen.getByRole("button", { name: "Run content (3)" }));
      await user.click(screen.getByRole("button", { name: "Publish due" }));

      expect(onRunResearch).toHaveBeenCalledTimes(1);
      expect(onRunContent).toHaveBeenCalledTimes(1);
      expect(onPublishDue).toHaveBeenCalledTimes(1);

      rerender(
        <ActionTriggersBar
          runningResearch={true}
          runningContent={true}
          publishing={true}
          onRunResearch={onRunResearch}
          onRunContent={onRunContent}
          onPublishDue={onPublishDue}
        />,
      );

      expect(
        screen.getByRole("button", { name: "Running research..." }),
      ).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "Running content..." }),
      ).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "Publishing..." }),
      ).toBeDisabled();
    });
  });

  describe("DashboardTabs", () => {
    it("renders all tabs with counts and invokes onSelectTab", async () => {
      const user = userEvent.setup();
      const onSelectTab = vi.fn();

      render(
        <DashboardTabs
          activeTab="products"
          onSelectTab={onSelectTab}
          counts={{ products: 4, orders: 2, programs: 7, content: 5 }}
        />,
      );

      const allTab = screen.getByRole("button", { name: "All Views" });
      const productsTab = screen.getByRole("button", {
        name: /E-books & Products/i,
      });

      expect(productsTab.className).toContain("bg-neutral-900");
      expect(allTab.className).toContain("bg-neutral-100");
      expect(screen.getByText("4")).toBeInTheDocument();
      expect(screen.getByText("7")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: /Orders/i }));
      expect(onSelectTab).toHaveBeenCalledWith("orders");
    });
  });

  describe("NeedsReviewSection", () => {
    it("renders nothing when needsReview is empty", () => {
      const { container } = render(
        <NeedsReviewSection
          needsReview={[]}
          busyId={null}
          onResolvePublication={vi.fn()}
        />,
      );
      expect(container.firstChild).toBeNull();
    });

    it("renders publications, external links, busy state, and resolution actions", async () => {
      const user = userEvent.setup();
      const onResolvePublication = vi.fn();
      const rows: Publication[] = [
        {
          id: "pub-1",
          content_item_id: "c-1",
          target: "wordpress",
          status: "needs_review",
          attempts: 2,
          external_id: "wp-99",
          external_url: "https://wp.example.com/p/99",
          error: "Read timeout",
          updated_at: "2026-11-10T00:00:00Z",
        },
        {
          id: "pub-2",
          content_item_id: "c-2",
          target: "x",
          status: "needs_review",
          attempts: 1,
          external_id: null,
          external_url: null,
          error: "502 Bad Gateway",
          updated_at: "2026-11-10T00:00:00Z",
        },
      ];

      const { rerender } = render(
        <NeedsReviewSection
          needsReview={rows}
          busyId="pub-2"
          onResolvePublication={onResolvePublication}
        />,
      );

      expect(
        screen.getByText("Publications needing review (2)"),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Check on WordPress" }),
      ).toHaveAttribute("href", "https://wp.example.com/p/99");

      const markPublishedButtons = screen.getAllByRole("button", {
        name: "Mark Published",
      });
      const notPublishedButtons = screen.getAllByRole("button", {
        name: "Not published",
      });

      expect(markPublishedButtons[0]).not.toBeDisabled();
      expect(markPublishedButtons[1]).toBeDisabled();
      expect(notPublishedButtons[1]).toBeDisabled();

      await user.click(markPublishedButtons[0]);
      expect(onResolvePublication).toHaveBeenCalledWith(
        "pub-1",
        "published",
        "wp-99",
      );

      await user.click(notPublishedButtons[0]);
      expect(onResolvePublication).toHaveBeenCalledWith(
        "pub-1",
        "not_published",
      );

      rerender(
        <NeedsReviewSection
          needsReview={rows}
          busyId={null}
          onResolvePublication={onResolvePublication}
        />,
      );
      await user.click(
        screen.getAllByRole("button", { name: "Mark Published" })[1],
      );
      expect(onResolvePublication).toHaveBeenCalledWith(
        "pub-2",
        "published",
        "",
      );
    });
  });

  describe("OrdersSection", () => {
    it("renders empty message when there are no orders", () => {
      render(<OrdersSection orders={[]} products={[]} />);
      expect(screen.getByText("No orders recorded yet.")).toBeInTheDocument();
    });

    it("renders matched product title, fallback product_id, buyer email, and price", () => {
      const products: Product[] = [
        {
          id: "prod-1",
          kind: "ebook",
          slug: "crm-guide",
          title: "CRM Mastery Guide",
          subtitle: null,
          description: null,
          price_cents: 2900,
          currency: "USD",
          status: "live",
          asset_pdf: null,
          asset_epub: null,
          extras: null,
          created_at: "2026-11-10T00:00:00Z",
          updated_at: "2026-11-10T00:00:00Z",
        },
      ];
      const orders: Order[] = [
        {
          id: "ord-1",
          product_id: "prod-1",
          provider: "stripe",
          provider_session_id: "cs_test_123",
          provider_payment_id: "pi_1",
          email: "buyer@example.com",
          amount_cents: 2900,
          currency: "USD",
          status: "fulfilled",
          consent_immediate_delivery: true,
          fulfilled_at: "2026-11-10T00:00:00Z",
          extras: null,
          created_at: "2026-11-10T00:00:00Z",
          updated_at: "2026-11-10T00:00:00Z",
        },
        {
          id: "ord-2",
          product_id: "unknown-prod",
          provider: "lemonsqueezy",
          provider_session_id: "ls_456",
          provider_payment_id: null,
          email: null,
          amount_cents: 1500,
          currency: "EUR",
          status: "refunded",
          consent_immediate_delivery: false,
          fulfilled_at: null,
          extras: null,
          created_at: "2026-11-10T00:00:00Z",
          updated_at: "2026-11-10T00:00:00Z",
        },
      ];

      render(<OrdersSection orders={orders} products={products} />);

      expect(screen.getByText("CRM Mastery Guide")).toBeInTheDocument();
      expect(screen.getByText("unknown-prod")).toBeInTheDocument();
      expect(screen.getByText(/Buyer: buyer@example.com/)).toBeInTheDocument();
      expect(screen.getByText("$29.00")).toBeInTheDocument();
      expect(screen.getByText("€15.00")).toBeInTheDocument();
    });
  });
});
