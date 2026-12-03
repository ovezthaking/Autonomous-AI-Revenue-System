import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ContentItemsSection } from "@/components/dashboard/content/content-items-section";
import { ContentMetricsTable } from "@/components/dashboard/content/content-metrics-table";
import type { ContentItem, ContentMetricRow } from "@/lib/api";

describe("Content dashboard sections", () => {
  describe("ContentItemsSection", () => {
    it("renders empty state when content list is empty", () => {
      render(
        <ContentItemsSection
          content={[]}
          busyId={null}
          onDecideContent={vi.fn()}
          onScheduleContent={vi.fn()}
        />,
      );
      expect(screen.getByText("No content generated yet.")).toBeInTheDocument();
    });

    it("renders draft, approved, and published content items and fires actions", async () => {
      const user = userEvent.setup();
      const onDecideContent = vi.fn();
      const onScheduleContent = vi.fn();

      const items: ContentItem[] = [
        {
          id: "c-draft",
          affiliate_program_id: "p-1",
          title: "Draft Blog Review",
          body: "Draft body text",
          channel: "blog",
          status: "draft",
          scheduled_for: null,
          published_at: null,
          created_at: "2026-11-10T00:00:00Z",
        },
        {
          id: "c-approved",
          affiliate_program_id: "p-1",
          title: "Approved Social Post",
          body: "Social body text",
          channel: "social",
          status: "approved",
          scheduled_for: null,
          published_at: null,
          created_at: "2026-11-10T00:00:00Z",
        },
        {
          id: "c-published",
          affiliate_program_id: "p-1",
          title: "Live Article",
          body: "Live body",
          channel: "blog",
          status: "published",
          scheduled_for: "2026-11-10T10:00:00Z",
          published_at: "2026-11-10T12:00:00Z",
          created_at: "2026-11-10T00:00:00Z",
        },
      ];

      render(
        <ContentItemsSection
          content={items}
          busyId={null}
          onDecideContent={onDecideContent}
          onScheduleContent={onScheduleContent}
        />,
      );

      expect(
        screen.getByText("Published at: 2026-11-10T12:00:00Z"),
      ).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Approve" }));
      expect(onDecideContent).toHaveBeenCalledWith("c-draft", "approve");

      await user.click(screen.getByRole("button", { name: "Reject" }));
      expect(onDecideContent).toHaveBeenCalledWith("c-draft", "reject");

      await user.click(screen.getByRole("button", { name: "Schedule" }));
      expect(onScheduleContent).toHaveBeenCalledWith("c-approved");
    });
  });

  describe("ContentMetricsTable", () => {
    it("renders empty state when metrics list is empty", () => {
      render(<ContentMetricsTable contentMetrics={[]} />);
      expect(
        screen.getByText("No content attribution metrics yet."),
      ).toBeInTheDocument();
    });

    it("renders metrics rows with publication link and fallback dash", () => {
      const rows: ContentMetricRow[] = [
        {
          id: "m-1",
          title: "Top CRM Tools",
          publication: "https://blog.example.com/top-crm",
          clicks: 120,
          conversions: 4,
          affiliate_cents: 8000,
          pending_cents: 2000,
          own_cents: 3800,
          cost_cents: 45,
        },
        {
          id: "",
          title: "Unpublished Draft",
          publication: null,
          clicks: 0,
          conversions: 0,
          affiliate_cents: 0,
          pending_cents: 0,
          own_cents: 0,
          cost_cents: 12,
        },
      ];

      render(<ContentMetricsTable contentMetrics={rows} />);

      expect(screen.getByText("Top CRM Tools")).toBeInTheDocument();
      expect(
        screen.getByRole("link", {
          name: "https://blog.example.com/top-crm",
        }),
      ).toHaveAttribute("href", "https://blog.example.com/top-crm");
      expect(screen.getByText("$80.00")).toBeInTheDocument();
      expect(screen.getByText("$20.00")).toBeInTheDocument();
      expect(screen.getByText("$38.00")).toBeInTheDocument();
      expect(screen.getByText("—")).toBeInTheDocument();
    });
  });
});
