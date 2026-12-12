import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../src/context/AuthContext";
import Navbar from "../src/components/Navbar";

afterEach(cleanup);

it("closes the mobile navigation on Escape, outside interaction and link selection", () => {
    render(<MemoryRouter><AuthContext.Provider value={{ isLoggedIn: false }}>
        <Navbar />
    </AuthContext.Provider></MemoryRouter>);
    const menu = screen.getByRole("button", {name:"메뉴"});
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(document, {key:"Escape"});
    expect(document.activeElement).toBe(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(menu);
    fireEvent.pointerDown(document.body);
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(menu);
    fireEvent.click(screen.getByRole("link", {name:"Projects"}));
    expect(menu.getAttribute("aria-expanded")).toBe("false");
});
