import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DashboardPage from "@/app/page";
import ShopPage from "@/app/shop/page";
import { useDashboard } from "@/hooks/use-dashboard";
import { useShop } from "@/hooks/use-shop";
import * as api from "@/lib/api";

vi.mock("@/hooks/use-dashboard", () => ({
  useDashboard: vi.fn(),
}));

vi.mock("@/hooks/use-shop", () => ({
  useShop: vi.fn(),
}));

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    fetchProductChapters: vi.fn(),
  };
});

describe("DashboardPage and ShopPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("DashboardPage", () => {
    const makeDashboardState = (
      overrides: Partial<ReturnType<typeof useDashboard>> = {},
    ): ReturnType<typeof useDashboard> => ({
      proposed: [
        {
          id: "prop-1",
          name: "Proposed Prog",
          url: null,
          affiliate_link: null,
          network: "awin",
          category: "crm",
          rationale: null,
          extras: null,
          status: "proposed",
          score: 80,
          created_at: "2026-11-10T00:00:00Z",
        },
      ],
      approved: [],
      rejected: [],
      applications: [
        {
          id: "app-1",
          name: "Pending App",
          url: null,
          affiliate_link: null,
          network: "awin",
          application_status: "not_applied",
          category: "crm",
          rationale: null,
          extras: null,
          status: "approved",
          score: 75,
          created_at: "2026-11-10T00:00:00Z",
        },
      ],
      brokenLinks: [],
      contentMetrics: [],
      content: [
        {
          id: "cnt-draft",
          affiliate_program_id: "prop-1",
          title: "Draft Content",
          body: "Body",
          channel: "blog",
          status: "draft",
          scheduled_for: null,
          published_at: null,
          created_at: "2026-11-10T00:00:00Z",
        },
        {
          id: "cnt-approved",
          affiliate_program_id: "prop-1",
          title: "Approved Content",
          body: "Body",
          channel: "social",
          status: "approved",
          scheduled_for: null,
          published_at: null,
          created_at: "2026-11-10T00:00:00Z",
        },
      ],
      tasks: [],
      products: [
        {
          id: "prod-outlined",
          kind: "ebook",
          slug: "crm-guide",
          title: "CRM Guide",
          subtitle: null,
          description: null,
          price_cents: 1900,
          currency: "USD",
          status: "outlined",
          asset_pdf: "ebooks/1.pdf",
          asset_epub: null,
          extras: null,
          created_at: "2026-11-10T00:00:00Z",
          updated_at: "2026-11-10T00:00:00Z",
        },
        {
          id: "prod-assembled",
          kind: "ebook",
          slug: "asm-guide",
          title: "Assembled Guide",
          subtitle: null,
          description: null,
          price_cents: 1900,
          currency: "USD",
          status: "assembled",
          asset_pdf: null,
          asset_epub: null,
          extras: null,
          created_at: "2026-11-10T00:00:00Z",
          updated_at: "2026-11-10T00:00:00Z",
        },
      ],
      orders: [],
      needsReview: [
        {
          id: "pub-1",
          content_item_id: "cnt-draft",
          target: "wordpress",
          status: "needs_review",
          attempts: 1,
          external_id: "wp-1",
          external_url: null,
          error: "Timeout",
          updated_at: "2026-11-10T00:00:00Z",
        },
      ],
      error: null,
      setError: vi.fn(),
      busyId: null,
      runningResearch: false,
      runningContent: false,
      publishing: false,
      proposingProducts: false,
      onDecideProgram: vi.fn().mockResolvedValue(true),
      onSaveLink: vi.fn().mockResolvedValue(true),
      onMarkApplied: vi.fn().mockResolvedValue(true),
      onMarkActive: vi.fn().mockResolvedValue(true),
      onMarkDeclined: vi.fn().mockResolvedValue(true),
      onRepairLink: vi.fn().mockResolvedValue(true),
      onDecideContent: vi.fn().mockResolvedValue(true),
      onScheduleContent: vi.fn().mockResolvedValue(true),
      onResolvePublication: vi.fn().mockResolvedValue(true),
      onDecideProduct: vi.fn().mockResolvedValue(true),
      onRecordReview: vi.fn().mockResolvedValue(true),
      onRetryChapters: vi.fn().mockResolvedValue(true),
      onOpenAsset: vi.fn().mockResolvedValue(undefined),
      onProposeProducts: vi.fn().mockResolvedValue(undefined),
      onRunResearch: vi.fn().mockResolvedValue(undefined),
      onRunContent: vi.fn().mockResolvedValue(undefined),
      onPublishDue: vi.fn().mockResolvedValue(undefined),
      ...overrides,
    });

    it("wires all section callbacks and displays error banner when present", async () => {
      const user = userEvent.setup();
      const state = makeDashboardState({ error: "Backend unreachable" });
      vi.mocked(useDashboard).mockReturnValue(state);
      vi.mocked(api.fetchProductChapters).mockRejectedValueOnce(
        new Error("Chapter load fail"),
      );

      render(<DashboardPage />);

      expect(screen.getByText("Backend unreachable")).toBeInTheDocument();

      // NeedsReviewSection callback
      await user.click(screen.getByRole("button", { name: "Mark Published" }));
      expect(state.onResolvePublication).toHaveBeenCalledWith(
        "pub-1",
        "published",
        "wp-1",
      );

      // ProductsSection callbacks: propose, decide, record review, open asset, onError
      await user.click(screen.getByRole("button", { name: "Propose Topics" }));
      expect(state.onProposeProducts).toHaveBeenCalledWith("crm");

      await user.click(
        screen.getByRole("button", { name: "Approve (Start Writing)" }),
      );
      expect(state.onDecideProduct).toHaveBeenCalledWith(
        state.products[0],
        "approve",
      );

      await user.click(screen.getByRole("button", { name: "Preview PDF" }));
      expect(state.onOpenAsset).toHaveBeenCalledWith("prod-outlined", "pdf");

      await user.type(screen.getByPlaceholderText("Reviewer name"), "Eve");
      await user.click(screen.getByRole("button", { name: "Record Review" }));
      expect(state.onRecordReview).toHaveBeenCalledWith(
        "prod-assembled",
        "Eve",
      );

      await user.click(
        screen.getAllByRole("button", { name: "View Outline & Chapters" })[0],
      );
      expect(state.setError).toHaveBeenCalledWith("Chapter load fail");

      // Programs callbacks: proposed decide, application applied/active/declined
      const approveButtons = screen.getAllByRole("button", { name: "Approve" });
      // approveButtons: [ProposedProgram Approve, Application Approve, ContentItem Approve]
      await user.click(approveButtons[0]);
      expect(state.onDecideProgram).toHaveBeenCalledWith("prop-1", "approve");

      await user.click(screen.getByRole("button", { name: "Zaaplikowano" }));
      expect(state.onMarkApplied).toHaveBeenCalledWith("app-1");

      await user.click(approveButtons[1]);
      expect(state.onMarkActive).toHaveBeenCalledWith(
        "app-1",
        "awin",
        undefined,
      );

      const rejectButtons = screen.getAllByRole("button", { name: "Reject" });
      // rejectButtons: [Outlined Product, Assembled Product, ProposedProgram, Application, ContentItem]
      await user.click(rejectButtons[3]);
      expect(state.onMarkDeclined).toHaveBeenCalledWith("app-1");

      // Content callbacks
      await user.click(approveButtons[2]);
      expect(state.onDecideContent).toHaveBeenCalledWith(
        "cnt-draft",
        "approve",
      );
      await user.click(screen.getByRole("button", { name: "Schedule" }));
      expect(state.onScheduleContent).toHaveBeenCalledWith("cnt-approved");

      // ActionTriggersBar callbacks
      await user.click(
        screen.getByRole("button", { name: "Run research (5)" }),
      );
      expect(state.onRunResearch).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole("button", { name: "Run content (3)" }));
      expect(state.onRunContent).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole("button", { name: "Publish due" }));
      expect(state.onPublishDue).toHaveBeenCalledTimes(1);
    });

    it("switches tabs and shows only sections matching the active tab", async () => {
      const user = userEvent.setup();
      vi.mocked(useDashboard).mockReturnValue(makeDashboardState());

      render(<DashboardPage />);

      // Switch to Orders tab
      await user.click(screen.getByRole("button", { name: /^Orders/i }));
      expect(
        screen.getByText("Customer Orders & Fulfillment"),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("E-books & Digital Products"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("Proposed affiliate programs"),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("Revenue by content")).not.toBeInTheDocument();

      // Switch to Products tab
      await user.click(
        screen.getByRole("button", { name: /^E-books & Products/i }),
      );
      expect(
        screen.getByText("E-books & Digital Products"),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Customer Orders & Fulfillment"),
      ).not.toBeInTheDocument();

      // Switch to Programs tab (shows programs + ContentMetricsTable, hides ContentItemsSection)
      await user.click(screen.getByRole("button", { name: /^Programs/i }));
      expect(
        screen.getByText("Proposed affiliate programs"),
      ).toBeInTheDocument();
      expect(screen.getByText("Revenue by content")).toBeInTheDocument();
      expect(screen.queryByText("Content items")).not.toBeInTheDocument();

      // Switch to Content tab
      await user.click(screen.getByRole("button", { name: /^Content/i }));
      expect(screen.getByText("Content items")).toBeInTheDocument();
      expect(
        screen.queryByText("Proposed affiliate programs"),
      ).not.toBeInTheDocument();
    });
  });

  describe("ShopPage", () => {
    it("renders shop sections, error alert, and forwards idea/listing decisions", async () => {
      const user = userEvent.setup();
      const handleIdeaDecision = vi.fn().mockResolvedValue(undefined);
      const handleListingDecision = vi.fn().mockResolvedValue(undefined);

      vi.mocked(useShop).mockReturnValue({
        ideas: [
          {
            id: "idea-1",
            term: "planner",
            title: "Daily Planner",
            kind: "printable",
            score: 0.9,
            score_breakdown: {},
            status: "proposed",
            blocked_reason: null,
            source_task_id: null,
            created_at: "2026-11-10T00:00:00Z",
            updated_at: "2026-11-10T00:00:00Z",
          },
        ],
        blocked: [],
        listings: [
          {
            id: "lst-1",
            product_id: "p-1",
            platform: "shopify",
            handle: "rs-daily-planner",
            external_id: null,
            external_variant_id: null,
            status: "draft",
            last_synced_at: null,
            error: null,
            created_at: "2026-11-10T00:00:00Z",
            updated_at: "2026-11-10T00:00:00Z",
          },
        ],
        orders: [],
        error: "Shopify sync warning",
        busyId: null,
        handleIdeaDecision,
        handleListingDecision,
      });

      const { rerender } = render(<ShopPage />);

      expect(screen.getByText("Sygnały i sklep")).toBeInTheDocument();
      expect(screen.getByText("Shopify sync warning")).toBeInTheDocument();

      const approveBtns = screen.getAllByRole("button", { name: "Approve" });
      await user.click(approveBtns[0]);
      expect(handleIdeaDecision).toHaveBeenCalledWith("idea-1", "approve");

      await user.click(approveBtns[1]);
      expect(handleListingDecision).toHaveBeenCalledWith("lst-1", "approve");

      // Without error
      vi.mocked(useShop).mockReturnValue({
        ideas: [],
        blocked: [],
        listings: [],
        orders: [],
        error: null,
        busyId: null,
        handleIdeaDecision,
        handleListingDecision,
      });
      rerender(<ShopPage />);
      expect(
        screen.queryByText("Shopify sync warning"),
      ).not.toBeInTheDocument();
    });
  });
});
