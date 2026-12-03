import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApplicationsSection } from "@/components/dashboard/programs/applications-section";
import { ApprovedProgramsSection } from "@/components/dashboard/programs/approved-programs-section";
import { BrokenLinksSection } from "@/components/dashboard/programs/broken-links-section";
import { ProposedProgramsSection } from "@/components/dashboard/programs/proposed-programs-section";
import { RejectedProgramsSection } from "@/components/dashboard/programs/rejected-programs-section";
import type { AffiliateLink, Recommendation } from "@/lib/api";

const makeRec = (overrides: Partial<Recommendation> = {}): Recommendation => ({
  id: "rec-1",
  name: "HubSpot",
  url: "https://hubspot.com/partners",
  affiliate_link: null,
  network: "impact",
  network_program_id: null,
  application_status: "not_applied",
  applied_at: null,
  category: "crm",
  rationale: "Strong recurring SaaS commission",
  extras: null,
  status: "proposed",
  score: 88,
  created_at: "2026-11-10T00:00:00Z",
  ...overrides,
});

describe("Program dashboard sections", () => {
  describe("ProposedProgramsSection", () => {
    it("renders empty state when proposed list is empty", () => {
      render(
        <ProposedProgramsSection
          proposed={[]}
          busyId={null}
          onDecideProgram={vi.fn()}
        />,
      );
      expect(
        screen.getByText("No pending recommendations."),
      ).toBeInTheDocument();
    });

    it("renders full and minimal items and handles approve/reject decisions", async () => {
      const user = userEvent.setup();
      const onDecideProgram = vi.fn();

      const items: Recommendation[] = [
        makeRec({
          id: "p-1",
          name: "Vendor Full",
          score: 92,
          rationale: "High EPC",
          url: "https://vendor.test/affiliates",
          extras: {
            score_breakdown: { commission: 40, cookie: 25 },
            evidence_url: "https://vendor.test/terms",
          },
        }),
        makeRec({
          id: "p-2",
          name: "Vendor Minimal",
          score: null,
          rationale: null,
          url: null,
          extras: null,
        }),
      ];

      render(
        <ProposedProgramsSection
          proposed={items}
          busyId="p-2"
          onDecideProgram={onDecideProgram}
        />,
      );

      expect(screen.getByText("92")).toBeInTheDocument();
      expect(screen.getByText("commission 40 · cookie 25")).toBeInTheDocument();
      expect(screen.getByText("High EPC")).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "https://vendor.test/affiliates" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "evidence source" }),
      ).toHaveAttribute("href", "https://vendor.test/terms");

      const approveButtons = screen.getAllByRole("button", { name: "Approve" });
      const rejectButtons = screen.getAllByRole("button", { name: "Reject" });
      expect(approveButtons[1]).toBeDisabled();
      expect(rejectButtons[1]).toBeDisabled();

      await user.click(approveButtons[0]);
      expect(onDecideProgram).toHaveBeenCalledWith("p-1", "approve");

      await user.click(rejectButtons[0]);
      expect(onDecideProgram).toHaveBeenCalledWith("p-1", "reject");
    });
  });

  describe("ApprovedProgramsSection", () => {
    it("renders empty state when approved list is empty", () => {
      render(
        <ApprovedProgramsSection
          approved={[]}
          busyId={null}
          onSaveLink={vi.fn()}
        />,
      );
      expect(screen.getByText("No approved programs.")).toBeInTheDocument();
    });

    it("edits affiliate link draft and resets draft only when save succeeds", async () => {
      const user = userEvent.setup();
      const onSaveLink = vi
        .fn<(id: string, link: string) => Promise<boolean>>()
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true);

      const items: Recommendation[] = [
        makeRec({
          id: "a-1",
          name: "Active Tool",
          application_status: "active",
          rationale: "Approved rationale",
          affiliate_link: "https://aff.test/initial",
        }),
        makeRec({
          id: "a-2",
          name: "Minimal Approved",
          application_status: undefined,
          rationale: null,
          affiliate_link: null,
        }),
      ];

      render(
        <ApprovedProgramsSection
          approved={items}
          busyId="a-2"
          onSaveLink={onSaveLink}
        />,
      );

      expect(screen.getByText("active")).toBeInTheDocument();
      expect(screen.getByText("Approved rationale")).toBeInTheDocument();

      const inputs = screen.getAllByPlaceholderText(
        "Affiliate link (manual / fallback)",
      );
      const saveButtons = screen.getAllByRole("button", { name: "Save link" });

      expect(inputs[0]).toHaveValue("https://aff.test/initial");
      expect(inputs[1]).toHaveValue("");
      expect(saveButtons[1]).toBeDisabled();

      await user.clear(inputs[0]);
      await user.type(inputs[0], "https://aff.test/updated");
      expect(inputs[0]).toHaveValue("https://aff.test/updated");

      // First save returns false -> draft remains
      await user.click(saveButtons[0]);
      expect(onSaveLink).toHaveBeenCalledWith(
        "a-1",
        "https://aff.test/updated",
      );
      expect(inputs[0]).toHaveValue("https://aff.test/updated");

      // Second save returns true -> draft cleared back to item.affiliate_link
      await user.click(saveButtons[0]);
      await waitFor(() => {
        expect(inputs[0]).toHaveValue("https://aff.test/initial");
      });
    });
  });

  describe("RejectedProgramsSection", () => {
    it("renders empty state and rejected items with optional fields", () => {
      const { rerender } = render(<RejectedProgramsSection rejected={[]} />);
      expect(screen.getByText("No rejected programs.")).toBeInTheDocument();

      rerender(
        <RejectedProgramsSection
          rejected={[
            makeRec({
              id: "rej-1",
              name: "Bad Fit",
              rationale: "Low payout",
              url: "https://bad.test",
            }),
            makeRec({
              id: "rej-2",
              name: "No Details",
              rationale: null,
              url: null,
            }),
          ]}
        />,
      );

      expect(screen.getByText("Bad Fit")).toBeInTheDocument();
      expect(screen.getByText("Low payout")).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "https://bad.test" }),
      ).toBeInTheDocument();
      expect(screen.getByText("No Details")).toBeInTheDocument();
    });
  });

  describe("ApplicationsSection", () => {
    it("renders empty state and handles markApplied, markActive, and markDeclined", async () => {
      const user = userEvent.setup();
      const onMarkApplied = vi.fn();
      const onMarkActive = vi.fn();
      const onMarkDeclined = vi.fn();

      const { rerender } = render(
        <ApplicationsSection
          applications={[]}
          busyId={null}
          onMarkApplied={onMarkApplied}
          onMarkActive={onMarkActive}
          onMarkDeclined={onMarkDeclined}
        />,
      );
      expect(
        screen.getByText("No programs waiting for approve."),
      ).toBeInTheDocument();

      rerender(
        <ApplicationsSection
          applications={[
            makeRec({
              id: "app-1",
              name: "App One",
              network: "AWIN",
              network_program_id: "1001",
              application_status: "not_applied",
              url: "https://app1.test",
              rationale: "Great fit",
              extras: {
                needs_reminder: true,
                facts: { cookie_days: 60 },
              },
            }),
            makeRec({
              id: "app-2",
              name: "App Two",
              network: null,
              network_program_id: null,
              application_status: undefined,
              url: null,
              rationale: null,
              extras: null,
            }),
          ]}
          busyId={null}
          onMarkApplied={onMarkApplied}
          onMarkActive={onMarkActive}
          onMarkDeclined={onMarkDeclined}
        />,
      );

      expect(screen.getByText(/Przypomnienie/)).toBeInTheDocument();
      expect(screen.getByText('{"cookie_days":60}')).toBeInTheDocument();

      // Click Zaaplikowano on app-1
      await user.click(screen.getByRole("button", { name: "Zaaplikowano" }));
      expect(onMarkApplied).toHaveBeenCalledWith("app-1");

      // Change network select and program_id input on app-1 and click Approve
      const selects = screen.getAllByRole("combobox");
      const inputs = screen.getAllByPlaceholderText("network_program_id");
      const approveButtons = screen.getAllByRole("button", { name: "Approve" });
      const rejectButtons = screen.getAllByRole("button", { name: "Reject" });

      expect(selects[0]).toHaveValue("awin");
      expect(selects[1]).toHaveValue("manual");

      await user.selectOptions(selects[0], "cj");
      await user.clear(inputs[0]);
      await user.type(inputs[0], "cj-555");
      await user.click(approveButtons[0]);
      expect(onMarkActive).toHaveBeenCalledWith("app-1", "cj", "cj-555");

      // Approve on app-2 with empty program_id passes undefined
      await user.click(approveButtons[1]);
      expect(onMarkActive).toHaveBeenCalledWith("app-2", "manual", undefined);

      // Reject on app-1
      await user.click(rejectButtons[0]);
      expect(onMarkDeclined).toHaveBeenCalledWith("app-1");
    });
  });

  describe("BrokenLinksSection", () => {
    it("renders empty state, link metadata, and repairs destination URL", async () => {
      const user = userEvent.setup();
      const onRepairLink = vi
        .fn<(id: string, destinationUrl: string) => Promise<boolean>>()
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true);

      const { rerender } = render(
        <BrokenLinksSection
          brokenLinks={[]}
          busyId={null}
          onRepairLink={onRepairLink}
        />,
      );
      expect(screen.getByText("No broken links.")).toBeInTheDocument();

      const links: AffiliateLink[] = [
        {
          id: "lnk-1",
          program_id: "p-1",
          program_name: "Freshdesk",
          content_item_id: "c-1",
          content_title: "Best Helpdesk Tools",
          destination_url: "https://old.example.com",
          tracking_url: "https://trk.example.com",
          slug: "fd-1",
          subid: "sub1",
          network: "impact",
          status: "broken",
          last_checked_at: null,
          created_at: "2026-11-10T00:00:00Z",
        },
        {
          id: "lnk-2",
          program_id: "p-2",
          program_name: null,
          content_item_id: null,
          content_title: null,
          destination_url: "https://old2.example.com",
          tracking_url: "https://trk2.example.com",
          slug: "fd-2",
          subid: "sub2",
          network: "direct",
          status: "broken",
          last_checked_at: null,
          created_at: "2026-11-10T00:00:00Z",
        },
      ];

      rerender(
        <BrokenLinksSection
          brokenLinks={links}
          busyId="lnk-2"
          onRepairLink={onRepairLink}
        />,
      );

      expect(screen.getByText("/go/fd-1")).toBeInTheDocument();
      expect(screen.getByText("Freshdesk")).toBeInTheDocument();
      expect(screen.getByText("Best Helpdesk Tools")).toBeInTheDocument();

      const inputs = screen.getAllByRole("textbox");
      const buttons = screen.getAllByRole("button", { name: "Napraw link" });
      expect(buttons[1]).toBeDisabled();

      await user.clear(inputs[0]);
      await user.type(inputs[0], "https://fixed.example.com");

      // First attempt returns false -> keeps draft
      await user.click(buttons[0]);
      expect(onRepairLink).toHaveBeenCalledWith(
        "lnk-1",
        "https://fixed.example.com",
      );
      expect(inputs[0]).toHaveValue("https://fixed.example.com");

      // Second attempt returns true -> clears draft back to prop value
      await user.click(buttons[0]);
      await waitFor(() => {
        expect(inputs[0]).toHaveValue("https://old.example.com");
      });
    });
  });
});
