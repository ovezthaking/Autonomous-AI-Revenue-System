import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProductCard } from "@/components/dashboard/products/product-card";
import { ProductChapters } from "@/components/dashboard/products/product-chapters";
import { ProductsSection } from "@/components/dashboard/products/products-section";
import * as api from "@/lib/api";
import type { Chapter, Product } from "@/lib/api";

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    fetchProductChapters: vi.fn(),
  };
});

const makeProduct = (overrides: Partial<Product> = {}): Product => ({
  id: "prod-1",
  kind: "ebook",
  slug: "crm-handbook",
  title: "CRM Handbook",
  subtitle: "Practical playbook",
  description: "Actionable CRM guide",
  price_cents: 1900,
  currency: "USD",
  status: "draft",
  asset_pdf: null,
  asset_epub: null,
  extras: null,
  created_at: "2026-11-10T00:00:00Z",
  updated_at: "2026-11-10T00:00:00Z",
  ...overrides,
});

describe("Product dashboard components", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("ProductChapters", () => {
    it("renders empty message when chapters array is empty", () => {
      render(<ProductChapters chapters={[]} />);
      expect(screen.getByText("No chapters recorded.")).toBeInTheDocument();
    });

    it("renders chapter list with tokens, status badges, and errors", () => {
      const chapters: Chapter[] = [
        {
          id: "ch-1",
          position: 1,
          title: "Introduction",
          brief: "Overview of CRM",
          status: "written",
          error: null,
          tokens_used: 1500,
        },
        {
          id: "ch-2",
          position: 2,
          title: "Pipelines",
          brief: "Deal stages",
          status: "failed",
          error: "Rate limit exceeded",
          tokens_used: null,
        },
      ];

      render(<ProductChapters chapters={chapters} />);

      expect(screen.getByText("1. Introduction")).toBeInTheDocument();
      expect(
        screen.getByText(/1,500 tokens|1\s?500 tokens/),
      ).toBeInTheDocument();
      expect(screen.getByText("2. Pipelines")).toBeInTheDocument();
      expect(
        screen.getByText("Error: Rate limit exceeded"),
      ).toBeInTheDocument();
    });
  });

  describe("ProductCard", () => {
    const baseCallbacks = () => ({
      onDecideProduct: vi.fn(),
      onRecordReview: vi.fn(),
      onRetryChapters: vi.fn<(id: string) => Promise<boolean>>(),
      onOpenAsset: vi.fn(),
      onError: vi.fn(),
    });

    it("handles draft and outlining stages", async () => {
      const user = userEvent.setup();
      const cb = baseCallbacks();
      const draft = makeProduct({ status: "draft" });

      const { rerender } = render(
        <ProductCard product={draft} isBusy={false} {...cb} />,
      );

      expect(screen.getByText("Practical playbook")).toBeInTheDocument();
      expect(screen.getByText("Actionable CRM guide")).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /View Outline & Chapters/i }),
      ).not.toBeInTheDocument();

      await user.click(
        screen.getByRole("button", { name: "Approve (Generate Outline)" }),
      );
      expect(cb.onDecideProduct).toHaveBeenCalledWith(draft, "approve");

      await user.click(screen.getByRole("button", { name: "Reject" }));
      expect(cb.onDecideProduct).toHaveBeenCalledWith(draft, "reject");

      rerender(
        <ProductCard
          product={makeProduct({
            status: "outlining",
            subtitle: null,
            description: null,
          })}
          isBusy={false}
          {...cb}
        />,
      );
      expect(
        screen.getByText("Generating outline in background..."),
      ).toBeInTheDocument();
    });

    it("toggles chapters and reports chapter loading errors on outlined product", async () => {
      const user = userEvent.setup();
      const cb = baseCallbacks();
      const outlined = makeProduct({ status: "outlined" });

      let resolveChapters!: (value: Chapter[]) => void;
      vi.mocked(api.fetchProductChapters).mockImplementationOnce(
        () =>
          new Promise<Chapter[]>((resolve) => {
            resolveChapters = resolve;
          }),
      );

      render(<ProductCard product={outlined} isBusy={false} {...cb} />);

      // Trigger loading state
      const toggleBtn = screen.getByRole("button", {
        name: "View Outline & Chapters",
      });
      await user.click(toggleBtn);
      expect(
        screen.getByRole("button", {
          name: "View Outline & Chapters (Loading...)",
        }),
      ).toBeInTheDocument();

      resolveChapters([
        {
          id: "c1",
          position: 1,
          title: "Ch 1",
          brief: "Brief",
          status: "pending",
          error: null,
          tokens_used: null,
        },
      ]);

      await waitFor(() => {
        expect(
          screen.getByRole("button", { name: "Hide Outline / Chapters" }),
        ).toBeInTheDocument();
      });
      expect(screen.getByText("1. Ch 1")).toBeInTheDocument();

      // Hide chapters
      await user.click(
        screen.getByRole("button", { name: "Hide Outline / Chapters" }),
      );
      expect(screen.queryByText("1. Ch 1")).not.toBeInTheDocument();

      // Error instance when loading chapters
      vi.mocked(api.fetchProductChapters).mockRejectedValueOnce(
        new Error("DB error"),
      );
      await user.click(
        screen.getByRole("button", { name: "View Outline & Chapters" }),
      );
      expect(cb.onError).toHaveBeenCalledWith("DB error");

      // Non-Error when loading chapters
      vi.mocked(api.fetchProductChapters).mockRejectedValueOnce("raw");
      await user.click(
        screen.getByRole("button", { name: "View Outline & Chapters" }),
      );
      expect(cb.onError).toHaveBeenCalledWith("Failed to load chapters");

      // Outlined decision buttons
      await user.click(
        screen.getByRole("button", { name: "Approve (Start Writing)" }),
      );
      expect(cb.onDecideProduct).toHaveBeenCalledWith(outlined, "approve");
      await user.click(screen.getByRole("button", { name: "Reject" }));
      expect(cb.onDecideProduct).toHaveBeenCalledWith(outlined, "reject");
    });

    it("handles writing stage and retrying failed chapters", async () => {
      const user = userEvent.setup();
      const cb = baseCallbacks();
      const writing = makeProduct({ status: "writing" });

      const failedChapter: Chapter = {
        id: "ch-fail",
        position: 1,
        title: "Broken Ch",
        brief: "Brief",
        status: "failed",
        error: "Timeout",
        tokens_used: null,
      };
      const fixedChapter: Chapter = {
        ...failedChapter,
        status: "written",
        error: null,
      };

      vi.mocked(api.fetchProductChapters)
        .mockResolvedValueOnce([failedChapter])
        .mockResolvedValueOnce([failedChapter])
        .mockRejectedValueOnce(new Error("Refresh ignored"));

      cb.onRetryChapters
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(true);

      render(<ProductCard product={writing} isBusy={false} {...cb} />);

      expect(screen.getByText("Writing chapters...")).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Retry Failed Chapters" }),
      ).not.toBeInTheDocument();

      // Load chapters to reveal failed chapter
      await user.click(
        screen.getByRole("button", { name: "View Outline & Chapters" }),
      );
      const retryBtn = await screen.findByRole("button", {
        name: "Retry Failed Chapters",
      });

      // 1) Retry returns false -> no chapter refresh
      await user.click(retryBtn);
      expect(cb.onRetryChapters).toHaveBeenCalledWith("prod-1");
      expect(api.fetchProductChapters).toHaveBeenCalledTimes(1);

      // 2) Retry returns true -> refreshes chapters (still failed so button stays)
      await user.click(retryBtn);
      await waitFor(() => {
        expect(api.fetchProductChapters).toHaveBeenCalledTimes(2);
      });

      // 3) Retry returns true & background refresh throws -> gracefully ignored
      await user.click(retryBtn);
      await waitFor(() => {
        expect(api.fetchProductChapters).toHaveBeenCalledTimes(3);
      });

      // 4) Next refresh returns fixedChapter -> Retry button disappears
      vi.mocked(api.fetchProductChapters).mockResolvedValueOnce([fixedChapter]);
      cb.onRetryChapters.mockResolvedValueOnce(true);
      await user.click(retryBtn);
      await waitFor(() => {
        expect(
          screen.queryByRole("button", { name: "Retry Failed Chapters" }),
        ).not.toBeInTheDocument();
      });
    });

    it("handles assembled, reviewed, live, and archived stages plus asset previews", async () => {
      const user = userEvent.setup();
      const cb = baseCallbacks();

      const assembledUnreviewed = makeProduct({
        status: "assembled",
        asset_pdf: "ebooks/1.pdf",
        asset_epub: "ebooks/1.epub",
        extras: null,
      });

      const { rerender } = render(
        <ProductCard product={assembledUnreviewed} isBusy={false} {...cb} />,
      );

      expect(screen.getByText(/Human review required:/)).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Preview PDF" }));
      expect(cb.onOpenAsset).toHaveBeenCalledWith("prod-1", "pdf");

      await user.click(screen.getByRole("button", { name: "Download EPUB" }));
      expect(cb.onOpenAsset).toHaveBeenCalledWith("prod-1", "epub");

      const recordBtn = screen.getByRole("button", { name: "Record Review" });
      expect(recordBtn).toBeDisabled();

      await user.type(screen.getByPlaceholderText("Reviewer name"), "Alice");
      expect(recordBtn).not.toBeDisabled();
      await user.click(recordBtn);
      expect(cb.onRecordReview).toHaveBeenCalledWith("prod-1", "Alice");

      await user.click(screen.getByRole("button", { name: "Reject" }));
      expect(cb.onDecideProduct).toHaveBeenCalledWith(
        assembledUnreviewed,
        "reject",
      );

      // Assembled + reviewed (with explicit reviewer and fallback "verified")
      const assembledReviewed = makeProduct({
        status: "assembled",
        extras: { reviewed_at: "2026-11-11T10:00:00Z", reviewed_by: "Bob" },
      });
      rerender(
        <ProductCard product={assembledReviewed} isBusy={false} {...cb} />,
      );
      expect(screen.getByText("Bob")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Approve to LIVE" }));
      expect(cb.onDecideProduct).toHaveBeenCalledWith(
        assembledReviewed,
        "approve",
      );

      rerender(
        <ProductCard
          product={makeProduct({
            status: "assembled",
            extras: { reviewed_at: "2026-11-11T10:00:00Z" },
          })}
          isBusy={false}
          {...cb}
        />,
      );
      expect(screen.getByText("verified")).toBeInTheDocument();

      // Live stage
      const liveProd = makeProduct({ status: "live" });
      rerender(<ProductCard product={liveProd} isBusy={false} {...cb} />);
      expect(screen.getByText("Ready for Sale")).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Store Page (/p/crm-handbook)" }),
      ).toHaveAttribute("href", "/p/crm-handbook");
      await user.click(screen.getByRole("button", { name: "Archive" }));
      expect(cb.onDecideProduct).toHaveBeenCalledWith(liveProd, "reject");

      // Archived stage
      rerender(
        <ProductCard
          product={makeProduct({ status: "archived" })}
          isBusy={false}
          {...cb}
        />,
      );
      expect(screen.getByText("Archived")).toBeInTheDocument();
    });
  });

  describe("ProductsSection", () => {
    it("proposes topics, filters products by status, and shows empty category state", async () => {
      const user = userEvent.setup();
      const onProposeProducts = vi.fn();

      const products: Product[] = [
        makeProduct({ id: "p-draft", title: "Draft Book", status: "draft" }),
        makeProduct({ id: "p-live", title: "Live Book", status: "live" }),
      ];

      const { rerender } = render(
        <ProductsSection
          products={products}
          busyId={null}
          proposingProducts={false}
          onProposeProducts={onProposeProducts}
          onDecideProduct={vi.fn()}
          onRecordReview={vi.fn()}
          onRetryChapters={vi.fn()}
          onOpenAsset={vi.fn()}
          onError={vi.fn()}
        />,
      );

      expect(screen.getByText("Draft Book")).toBeInTheDocument();
      expect(screen.getByText("Live Book")).toBeInTheDocument();

      // Propose topics input
      const nicheInput = screen.getByPlaceholderText(
        "Niche (e.g. crm, dev tools)",
      );
      expect(nicheInput).toHaveValue("crm");
      await user.clear(nicheInput);
      expect(
        screen.getByRole("button", { name: "Propose Topics" }),
      ).toBeDisabled();

      await user.type(nicheInput, "fintech");
      await user.click(screen.getByRole("button", { name: "Propose Topics" }));
      expect(onProposeProducts).toHaveBeenCalledWith("fintech");

      // Filter by Live (1)
      await user.click(screen.getByRole("button", { name: "Live (1)" }));
      expect(screen.getByText("Live Book")).toBeInTheDocument();
      expect(screen.queryByText("Draft Book")).not.toBeInTheDocument();

      // Filter by Outlined (0) -> empty message
      await user.click(screen.getByRole("button", { name: "Outlined (0)" }));
      expect(
        screen.getByText(/No products found in this category/),
      ).toBeInTheDocument();

      // Proposing state
      rerender(
        <ProductsSection
          products={products}
          busyId={null}
          proposingProducts={true}
          onProposeProducts={onProposeProducts}
          onDecideProduct={vi.fn()}
          onRecordReview={vi.fn()}
          onRetryChapters={vi.fn()}
          onOpenAsset={vi.fn()}
          onError={vi.fn()}
        />,
      );
      expect(
        screen.getByRole("button", { name: "Proposing..." }),
      ).toBeDisabled();
    });
  });
});
