import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DownloadTokenPage from "@/app/download/[token]/page";
import PurchaseCancelPage from "@/app/p/cancel/page";
import PurchaseSuccessPage from "@/app/p/success/page";
import SlugCancelPage from "@/app/p/[slug]/cancel/page";
import SlugSuccessPage from "@/app/p/[slug]/success/page";
import * as api from "@/lib/api";
import type { DownloadVerification } from "@/lib/api";

const mockGetParam = vi.fn<(key: string) => string | null>();

vi.mock("next/navigation", () => ({
  useSearchParams: () => ({
    get: mockGetParam,
  }),
}));

vi.mock("@/lib/api", () => ({
  consumeDownloadToken: vi.fn(),
  fetchOrderBySession: vi.fn(),
  verifyDownloadToken: vi.fn(),
}));

const sampleInfo: DownloadVerification = {
  status: "valid",
  title: "AI Ops Playbook",
  slug: "ai-ops-guide",
  downloads_used: 1,
  max_downloads: 5,
  remaining_downloads: 4,
  expires_at: "2026-12-10T12:00:00Z",
};

describe("Checkout result and DownloadTokenPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe("PurchaseCancelPage and slug re-exports", () => {
    it("renders cancellation notice and re-exports match", () => {
      expect(SlugCancelPage).toBe(PurchaseCancelPage);
      expect(SlugSuccessPage).toBe(PurchaseSuccessPage);

      render(<PurchaseCancelPage />);
      expect(
        screen.getByRole("heading", { name: "Your checkout was cancelled" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Return to Dashboard" }),
      ).toHaveAttribute("href", "/");
    });
  });

  describe("PurchaseSuccessPage", () => {
    it("renders without session_id and does not poll", () => {
      mockGetParam.mockReturnValue(null);

      render(<PurchaseSuccessPage />);

      expect(
        screen.getByRole("heading", { name: "Thank you for your purchase!" }),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Checkout Session:/)).not.toBeInTheDocument();
      expect(api.fetchOrderBySession).not.toHaveBeenCalled();
    });

    it("polls order status when session_id is present, ignores transient errors, and cleans up on unmount", async () => {
      vi.useFakeTimers();
      mockGetParam.mockReturnValue("cs_test_999");

      vi.mocked(api.fetchOrderBySession)
        .mockRejectedValueOnce(new Error("webhook pending"))
        .mockResolvedValueOnce({ id: "ord-1", status: "fulfilled" });

      const { unmount } = render(<PurchaseSuccessPage />);

      expect(screen.getByText("cs_test_999")).toBeInTheDocument();
      expect(
        screen.getByText("awaiting webhook confirmation..."),
      ).toBeInTheDocument();

      // First poll rejected -> still awaiting
      await act(async () => {
        await Promise.resolve();
      });
      expect(
        screen.getByText("awaiting webhook confirmation..."),
      ).toBeInTheDocument();

      // Advance 3s -> second poll resolves "fulfilled"
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(screen.getByText("fulfilled")).toBeInTheDocument();
      unmount();

      // Unmount while poll request is in flight (active === false branch)
      let resolveLate!: (v: { id: string; status: string }) => void;
      vi.mocked(api.fetchOrderBySession).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveLate = resolve;
          }),
      );
      const { unmount: unmount2 } = render(<PurchaseSuccessPage />);
      unmount2();
      await act(async () => {
        resolveLate({ id: "ord-2", status: "fulfilled" });
      });
    });
  });

  describe("DownloadTokenPage", () => {
    const renderDownload = async (token = "tok-abc") => {
      const params = Promise.resolve({ token });
      let utils!: ReturnType<typeof render>;
      await act(async () => {
        utils = render(
          <Suspense fallback={<p>Suspending...</p>}>
            <DownloadTokenPage params={params} />
          </Suspense>,
        );
      });
      return utils;
    };

    it("handles loading, unmount before settle, and invalid/expired token states", async () => {
      let resolveVerify!: (v: DownloadVerification) => void;
      vi.mocked(api.verifyDownloadToken).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveVerify = resolve;
          }),
      );

      const first = await renderDownload();
      expect(
        screen.getByText("Verifying download link..."),
      ).toBeInTheDocument();
      first.unmount();
      await act(async () => {
        resolveVerify(sampleInfo);
      });

      // Unmount before reject
      let rejectVerify!: (e: unknown) => void;
      vi.mocked(api.verifyDownloadToken).mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectVerify = reject;
          }),
      );
      const second = await renderDownload();
      second.unmount();
      await act(async () => {
        rejectVerify(new Error("late"));
      });

      // Error instance
      vi.mocked(api.verifyDownloadToken).mockRejectedValueOnce(
        new Error("Token revoked"),
      );
      const third = await renderDownload();
      await waitFor(() => {
        expect(
          screen.getByText("Download Link Unavailable"),
        ).toBeInTheDocument();
      });
      expect(screen.getByText("Token revoked")).toBeInTheDocument();
      third.unmount();

      // Non-Error rejection
      vi.mocked(api.verifyDownloadToken).mockRejectedValueOnce("raw");
      const fourth = await renderDownload();
      await waitFor(() => {
        expect(
          screen.getByText("Invalid or expired download link"),
        ).toBeInTheDocument();
      });
      fourth.unmount();

      // Null info without error -> fallback unavailable message
      vi.mocked(api.verifyDownloadToken).mockResolvedValueOnce(
        null as unknown as DownloadVerification,
      );
      await renderDownload();
      await waitFor(() => {
        expect(
          screen.getByText(
            "This download link has expired, been revoked, or reached its maximum download limit.",
          ),
        ).toBeInTheDocument();
      });
    });

    it("consumes download token, opens signed URL, updates quota to exhausted, and handles errors", async () => {
      const user = userEvent.setup();
      const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

      vi.mocked(api.verifyDownloadToken).mockResolvedValueOnce(sampleInfo);
      const view = await renderDownload();

      await waitFor(() => {
        expect(
          screen.getByRole("heading", { name: "AI Ops Playbook" }),
        ).toBeInTheDocument();
      });
      expect(screen.getByText("1 / 5")).toBeInTheDocument();

      const dlBtn = screen.getByRole("button", {
        name: "Download E-Book (PDF) — 4 remaining",
      });

      // 1) Error and non-Error during consumeDownloadToken
      vi.mocked(api.consumeDownloadToken).mockRejectedValueOnce(
        new Error("S3 error"),
      );
      await user.click(dlBtn);
      expect(screen.getByText("S3 error")).toBeInTheDocument();

      vi.mocked(api.consumeDownloadToken).mockRejectedValueOnce("raw");
      await user.click(dlBtn);
      expect(screen.getByText("Download failed")).toBeInTheDocument();

      // 2) In-flight guard + success exhausting remaining quota
      let resolveConsume!: (v: {
        url: string;
        downloads_used: number;
        max_downloads: number;
        remaining_downloads: number;
      }) => void;
      vi.mocked(api.consumeDownloadToken).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveConsume = resolve;
          }),
      );

      await user.click(dlBtn);
      const generatingBtn = screen.getByRole("button", {
        name: "Generating Signed PDF Link...",
      });
      expect(generatingBtn).toBeDisabled();

      // Guard when downloading is true (e.g. rapid programmatic/concurrent trigger)
      const reactPropsKey = Object.keys(generatingBtn).find((k) =>
        k.startsWith("__reactProps$"),
      )!;
      await act(async () => {
        await (
          generatingBtn as unknown as Record<
            string,
            { onClick: () => Promise<void> }
          >
        )[reactPropsKey].onClick();
      });
      expect(api.consumeDownloadToken).toHaveBeenCalledTimes(3);

      await act(async () => {
        resolveConsume({
          url: "https://s3.test/signed.pdf",
          downloads_used: 5,
          max_downloads: 5,
          remaining_downloads: 0,
        });
      });

      expect(openSpy).toHaveBeenCalledWith(
        "https://s3.test/signed.pdf",
        "_blank",
        "noopener,noreferrer",
      );
      expect(screen.getByText("5 / 5")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Download Quota Exhausted" }),
      ).toBeDisabled();

      // 3) Cover prev === null branch in setInfo updater if info became null mid-flight
      view.unmount();
      vi.mocked(api.verifyDownloadToken)
        .mockResolvedValueOnce(sampleInfo)
        .mockResolvedValueOnce(null as unknown as DownloadVerification);

      let resolveConsumeNullPrev!: (v: {
        url: string;
        downloads_used: number;
        max_downloads: number;
        remaining_downloads: number;
      }) => void;
      vi.mocked(api.consumeDownloadToken).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveConsumeNullPrev = resolve;
          }),
      );

      const p1 = Promise.resolve({ token: "tok-1" });
      let rerenderFn!: ReturnType<typeof render>["rerender"];
      await act(async () => {
        const rendered = render(
          <Suspense fallback={<p>Suspending...</p>}>
            <DownloadTokenPage params={p1} />
          </Suspense>,
        );
        rerenderFn = rendered.rerender;
      });

      await user.click(
        screen.getByRole("button", {
          name: "Download E-Book (PDF) — 4 remaining",
        }),
      );

      // Re-render with a new token that resolves info to null before consumeDownloadToken finishes
      const p2 = Promise.resolve({ token: "tok-2" });
      await act(async () => {
        rerenderFn(
          <Suspense fallback={<p>Suspending...</p>}>
            <DownloadTokenPage params={p2} />
          </Suspense>,
        );
      });

      await act(async () => {
        resolveConsumeNullPrev({
          url: "https://s3.test/signed2.pdf",
          downloads_used: 2,
          max_downloads: 5,
          remaining_downloads: 3,
        });
      });
      expect(screen.getByText("Download Link Unavailable")).toBeInTheDocument();
    });
  });
});
