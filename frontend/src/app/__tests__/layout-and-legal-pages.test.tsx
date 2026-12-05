import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/font/google", () => ({
  Geist: () => ({ variable: "--font-geist-sans" }),
  Geist_Mono: () => ({ variable: "--font-geist-mono" }),
  JetBrains_Mono: () => ({ variable: "--font-mono" }),
}));

vi.mock("@/app/globals.css", () => ({}));

import RootLayout, { metadata } from "@/app/layout";
import ContactPage from "@/app/legal/contact/page";
import PrivacyPage from "@/app/legal/privacy/page";
import RefundsPage from "@/app/legal/refunds/page";
import TermsPage from "@/app/legal/terms/page";

describe("RootLayout and Legal pages", () => {
  it("exports metadata and builds RootLayout element with font classes", () => {
    expect(metadata.title).toBe("Create Next App");

    const tree = RootLayout({
      children: <div data-testid="layout-child">Hello</div>,
      params: Promise.resolve({}),
    });

    expect(tree.type).toBe("html");
    expect(tree.props.lang).toBe("en");
    expect(tree.props.className).toContain("--font-geist-sans");
    expect(tree.props.className).toContain("--font-geist-mono");
    expect(tree.props.className).toContain("--font-mono");

    const body = tree.props.children;
    expect(body.type).toBe("body");
    expect(body.props.className).toContain("min-h-full");

    render(body.props.children);
    expect(screen.getByTestId("layout-child")).toHaveTextContent("Hello");
  });

  it("renders ContactPage", () => {
    render(<ContactPage />);
    expect(
      screen.getByRole("heading", { name: "Contact & Seller Information" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/support@example.com/)).toBeInTheDocument();
  });

  it("renders PrivacyPage", () => {
    render(<PrivacyPage />);
    expect(
      screen.getByRole("heading", { name: "Privacy Policy" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/GDPR/)).toBeInTheDocument();
  });

  it("renders RefundsPage", () => {
    render(<RefundsPage />);
    expect(
      screen.getByRole("heading", { name: "Refund Policy" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Article 16\(m\)/)).toBeInTheDocument();
  });

  it("renders TermsPage", () => {
    render(<TermsPage />);
    expect(
      screen.getByRole("heading", { name: "Terms of Service" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/1\. License:/)).toBeInTheDocument();
  });
});
