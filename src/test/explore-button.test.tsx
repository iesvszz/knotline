import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import ExploreButton from "@/components/ui/explore-button";

describe("ExploreButton", () => {
  it("renders the normal Explore Archive CTA and calls the archive action on each click", async () => {
    const onClick = vi.fn();
    render(<ExploreButton onClick={onClick} />);

    const button = screen.getByRole("button", { name: /explore archive/i });
    expect(button).toHaveTextContent("Explore Archive");

    fireEvent.click(button);
    await waitFor(() => expect(onClick).toHaveBeenCalledTimes(1), { timeout: 1000 });

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(2);
  });
});
