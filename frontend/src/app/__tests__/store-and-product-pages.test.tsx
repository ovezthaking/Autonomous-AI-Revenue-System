import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ProductLandingPage from "@/app/p/[slug]/page";
import StoreCatalogPage from "@/app/store/page";
import * as api from "@/lib/api";
import type { Product, ProductSample } from "@/lib/api";

vi.mock("@/lib/api", () => ({
  createCheckout: vi.fn(),
  fetchLiveProducts: vi.fn(),
  fetchProductBySlug: vi.fn(),
  fetchProductSample: vi.fn(),
}));

const makeProduct = (overrides: Partial<Product> = {}): Product => ({
  id: "prod-1",
  kind: "ebook",
  slug: "ai-ops-guide",
  title: "AI Ops Playbook",
  subtitle: "Scaling autonomous agents",
  description: "Deep dive into production workflows",
  price_cents: 2900,
  currency: "USD",
  status: "live",
  asset_pdf: "ebooks/ai-ops.pdf",
  asset_epub: "ebooks/ai-ops.epub",
  extras: null,
  created_at: "2026-11-10T00:00:00Z",
  updated_at: "2026-11-10T00:00:00Z",
  ...overrides,
});

describe("StoreCatalogPage and ProductLandingPage", () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(window, "location", {
      configurable: true,
      value: originalLocation,
    });
  });

  describe("StoreCatalogPage", () => {
    it("renders loading state, empty catalog, and handles unmount before settle", async () => {
      let resolvePending!: (rows: Product[]) => void;
      vi.mocked(api.fetchLiveProducts).mockImplementationOnce(
        () =>
          new Promise<Product[]>((resolve) => {
            resolvePending = resolve;
          }),
      );

      const { unmount } = render(<StoreCatalogPage />);
      expect(
        screen.getByText("Loading published books..."),
      ).toBeInTheDocument();
      unmount();
      await act(async () => {
        resolvePending([]);
      });

      // Unmount before reject
      let rejectPending!: (reason?: unknown) => void;
      vi.mocked(api.fetchLiveProducts).mockImplementationOnce(
        () =>
          new Promise<Product[]>((_, reject) => {
            rejectPending = reject;
          }),
      );
      const { unmount: unmount2 } = render(<StoreCatalogPage />);
      unmount2();
      await act(async () => {
        rejectPending(new Error("late error"));
      });

      // Mounted empty catalog
      vi.mocked(api.fetchLiveProducts).mockResolvedValueOnce([]);
      render(<StoreCatalogPage />);
      await waitFor(() => {
        expect(
          screen.getByText("No products currently available"),
        ).toBeInTheDocument();
      });
    });

    it("renders error states for Error and non-Error rejections", async () => {
      vi.mocked(api.fetchLiveProducts).mockRejectedValueOnce(
        new Error("Catalog offline"),
      );
      const { unmount } = render(<StoreCatalogPage />);
      await waitFor(() => {
        expect(screen.getByText("Catalog offline")).toBeInTheDocument();
      });
      unmount();

      vi.mocked(api.fetchLiveProducts).mockRejectedValueOnce("raw failure");
      render(<StoreCatalogPage />);
      await waitFor(() => {
        expect(screen.getByText("Failed to load catalog")).toBeInTheDocument();
      });
    });

    it("renders products and filters by title, subtitle, description, and empty match", async () => {
      const user = userEvent.setup();
      vi.mocked(api.fetchLiveProducts).mockResolvedValueOnce([
        makeProduct({
          id: "p-1",
          title: "AI Ops Playbook",
          subtitle: "Scaling autonomous agents",
          description: "Deep dive into production workflows",
        }),
        makeProduct({
          id: "p-2",
          slug: "minimal-book",
          title: "Minimal Guide",
          subtitle: null,
          description: null,
          price_cents: 1500,
          currency: "EUR",
        }),
      ]);

      render(<StoreCatalogPage />);

      await waitFor(() => {
        expect(screen.getByText("AI Ops Playbook")).toBeInTheDocument();
      });
      expect(screen.getByText("29.00 USD")).toBeInTheDocument();
      expect(screen.getByText("15.00 EUR")).toBeInTheDocument();

      const searchInput = screen.getByPlaceholderText(
        "Search e-books and guides...",
      );

      // Search matching subtitle
      await user.type(searchInput, "autonomous");
      expect(screen.getByText("AI Ops Playbook")).toBeInTheDocument();
      expect(screen.queryByText("Minimal Guide")).not.toBeInTheDocument();

      // Search matching description
      await user.clear(searchInput);
      await user.type(searchInput, "workflows");
      expect(screen.getByText("AI Ops Playbook")).toBeInTheDocument();

      // Search matching nothing
      await user.clear(searchInput);
      await user.type(searchInput, "nonexistent-xyz");
      expect(
        screen.getByText("No products match your search"),
      ).toBeInTheDocument();
    });
  });

  describe("ProductLandingPage", () => {
    const renderLanding = async (slug = "ai-ops-guide") => {
      const params = Promise.resolve({ slug });
      let utils!: ReturnType<typeof render>;
      await act(async () => {
        utils = render(
          <Suspense fallback={<p>Suspending...</p>}>
            <ProductLandingPage params={params} />
          </Suspense>,
        );
      });
      return utils;
    };

    it("handles loading, unmount before settle, and not-found / error states", async () => {
      let resolveProd!: (p: Product) => void;
      vi.mocked(api.fetchProductBySlug).mockImplementationOnce(
        () =>
          new Promise<Product>((resolve) => {
            resolveProd = resolve;
          }),
      );
      vi.mocked(api.fetchProductSample).mockResolvedValueOnce({
        slug: "s",
        title: "T",
        chapters: [],
        sample_chapter: null,
      });

      const first = await renderLanding();
      expect(screen.getByText("Loading product...")).toBeInTheDocument();
      first.unmount();
      await act(async () => {
        resolveProd(makeProduct());
      });

      // Unmount before reject
      let rejectProd!: (e: unknown) => void;
      vi.mocked(api.fetchProductBySlug).mockImplementationOnce(
        () =>
          new Promise<Product>((_, reject) => {
            rejectProd = reject;
          }),
      );
      vi.mocked(api.fetchProductSample).mockResolvedValueOnce({
        slug: "s",
        title: "T",
        chapters: [],
        sample_chapter: null,
      });
      const second = await renderLanding();
      second.unmount();
      await act(async () => {
        rejectProd(new Error("late"));
      });

      // Error instance -> Product Not Found with error message
      vi.mocked(api.fetchProductBySlug).mockRejectedValueOnce(
        new Error("404 Not Found"),
      );
      vi.mocked(api.fetchProductSample).mockResolvedValueOnce({} as never);
      const third = await renderLanding();
      await waitFor(() => {
        expect(screen.getByText("Product Not Found")).toBeInTheDocument();
      });
      expect(screen.getByText("404 Not Found")).toBeInTheDocument();
      third.unmount();

      // Non-Error rejection -> fallback "Product not available"
      vi.mocked(api.fetchProductBySlug).mockRejectedValueOnce("raw");
      vi.mocked(api.fetchProductSample).mockResolvedValueOnce({} as never);
      const fourth = await renderLanding();
      await waitFor(() => {
        expect(screen.getByText("Product not available")).toBeInTheDocument();
      });
      fourth.unmount();

      // Null product without thrown error -> fallback message
      vi.mocked(api.fetchProductBySlug).mockResolvedValueOnce(
        null as unknown as Product,
      );
      vi.mocked(api.fetchProductSample).mockResolvedValueOnce(
        null as unknown as ProductSample,
      );
      await renderLanding();
      await waitFor(() => {
        expect(
          screen.getByText(
            "This e-book is not available for purchase right now.",
          ),
        ).toBeInTheDocument();
      });
    });

    it("renders product, sample chapters, EU consent gate, and checkout redirect/errors", async () => {
      const user = userEvent.setup();
      Object.defineProperty(window, "location", {
        configurable: true,
        value: {
          search: "?utm_content=post-77",
          href: "http://localhost:3000/p/ai-ops-guide?utm_content=post-77",
        },
      });

      const sample: ProductSample = {
        slug: "ai-ops-guide",
        title: "AI Ops Playbook",
        chapters: [
          { position: 1, title: "Foundations", brief: "Core architecture" },
          { position: 2, title: "Deployment", brief: "" },
        ],
        sample_chapter: {
          position: 1,
          title: "Foundations",
          body: "Sample chapter full text...",
        },
      };

      vi.mocked(api.fetchProductBySlug).mockResolvedValueOnce(makeProduct());
      vi.mocked(api.fetchProductSample).mockResolvedValueOnce(sample);

      const view = await renderLanding();

      await waitFor(() => {
        expect(
          screen.getByRole("heading", { name: "AI Ops Playbook" }),
        ).toBeInTheDocument();
      });
      expect(
        screen.getByText("Table of Contents (2 Chapters)"),
      ).toBeInTheDocument();
      expect(screen.getByText("Core architecture")).toBeInTheDocument();
      expect(
        screen.getByText("Sample chapter full text..."),
      ).toBeInTheDocument();

      const buyBtn = screen.getByRole("button", {
        name: "Buy Now — 29.00 USD",
      });
      expect(buyBtn).toBeDisabled();

      const triggerReactClick = async (el: HTMLElement) => {
        const key = Object.keys(el).find((k) => k.startsWith("__reactProps$"))!;
        await act(async () => {
          await (
            el as unknown as Record<string, { onClick: () => Promise<void> }>
          )[key].onClick();
        });
      };

      // Guard when !consent
      await triggerReactClick(buyBtn);
      expect(api.createCheckout).not.toHaveBeenCalled();

      // Check consent
      await user.click(screen.getByRole("checkbox"));
      expect(buyBtn).not.toBeDisabled();

      // 1) Checkout failure with Error and non-Error
      vi.mocked(api.createCheckout).mockRejectedValueOnce(
        new Error("Stripe unavailable"),
      );
      await user.click(buyBtn);
      expect(screen.getByText("Stripe unavailable")).toBeInTheDocument();

      vi.mocked(api.createCheckout).mockRejectedValueOnce("raw");
      await user.click(buyBtn);
      expect(screen.getByText("Checkout failed")).toBeInTheDocument();

      // 2) Checkout in-flight guard + redirect on success
      let resolveCheckout!: (v: { url: string; session_id: string }) => void;
      vi.mocked(api.createCheckout).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveCheckout = resolve;
          }),
      );

      await user.click(buyBtn);
      const redirectingBtn = screen.getByRole("button", {
        name: "Redirecting to Checkout...",
      });
      expect(redirectingBtn).toBeDisabled();

      // Guard when checkingOut is true
      await triggerReactClick(redirectingBtn);
      expect(api.createCheckout).toHaveBeenCalledTimes(3);

      await act(async () => {
        resolveCheckout({
          url: "https://checkout.stripe.com/pay/cs_1",
          session_id: "cs_1",
        });
      });
      expect(window.location.href).toBe("https://checkout.stripe.com/pay/cs_1");
      view.unmount();

      // Minimal product without subtitle, description, chapters, or sample_chapter
      vi.mocked(api.fetchProductBySlug).mockResolvedValueOnce(
        makeProduct({ subtitle: null, description: null }),
      );
      vi.mocked(api.fetchProductSample).mockResolvedValueOnce(
        null as unknown as ProductSample,
      );
      await renderLanding();
      await waitFor(() => {
        expect(
          screen.getByText(/0 comprehensive chapters/),
        ).toBeInTheDocument();
      });
    });
  });
});
